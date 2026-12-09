document.querySelectorAll('[data-lineage]').forEach(root => {
    const find = selector => root.querySelector(selector);
    const scroll = find('[data-lineage-scroll]');
    const actions = find('#node-actions');
    const form = find('[data-fork-form]');
    const result = find('[data-result]');
    const prompt = find('[data-prompt]');
    const cancel = find('[data-cancel]');
    const nodes = Array.from(root.querySelectorAll('[data-node]'));
    let selected = nodes.find(node => node.dataset.node === result.dataset.target);
    let first = null;
    const graph = scroll.firstElementChild;
    const deletion = find('[data-delete-dialog]');
    const deleteButton = find('[data-delete-open]');
    let multiplier = 1;

    function resizeGraph() {
        const width = parseFloat(graph.style.getPropertyValue('--graph-width'));
        const height = parseFloat(graph.style.getPropertyValue('--graph-height'));
        const fit = Math.min(scroll.clientWidth / width, scroll.clientHeight / height, 1.12);
        graph.style.zoom = fit * multiplier;
        scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
        scroll.scrollTop = scroll.scrollHeight - scroll.clientHeight;
        placeActions();
    }

    find('.lineage-zoom').addEventListener('click', event => {
        const direction = event.target.dataset.zoom;
        if (!direction) return;
        multiplier = direction === 'fit' ? 1 : Math.max(.65, Math.min(8, multiplier * (direction === 'in' ? 1.3 : 1 / 1.3)));
        resizeGraph();
    });
    new ResizeObserver(resizeGraph).observe(scroll);
    deleteButton.addEventListener('click', () => {
        find('[data-delete-label]').textContent = selected.dataset.label;
        find('[data-delete-form]').action = selected.dataset.delete;
        deletion.showModal();
    });
    find('[data-delete-cancel]').addEventListener('click', () => deletion.close());

    function placeActions() {
        if (actions.hidden || !selected) return;
        const box = selected.getBoundingClientRect();
        const available = document.documentElement.clientWidth;
        actions.style.left = Math.max(10, Math.min(box.left, available - actions.offsetWidth - 10)) + 'px';
        const below = box.bottom + 7;
        actions.style.top = Math.max(8, below + actions.offsetHeight < innerHeight ? below : box.top - actions.offsetHeight - 7) + 'px';
    }

    function close(restoreFocus = true) {
        actions.hidden = true;
        form.hidden = true;
        if (!result.hidden) {
            result.hidden = true;
            const url = new URL(location.href);
            url.searchParams.delete('baseline');
            url.searchParams.delete('target');
            history.replaceState(null, '', url);
        }
        selected?.setAttribute('aria-expanded', 'false');
        first?.removeAttribute('data-first');
        first = null;
        cancel.hidden = true;
        prompt.textContent = 'Выбери версию на дереве';
        if (restoreFocus) selected?.focus({preventScroll:true});
    }

    function choose(node) {
        if (first) {
            if (first === node) { prompt.textContent = 'Выбери другую версию'; return; }
            const url = new URL(root.dataset.history, location.origin);
            url.searchParams.set('baseline', first.dataset.node);
            url.searchParams.set('target', node.dataset.node);
            location.assign(url);
            return;
        }
        const toggle = selected === node && !actions.hidden;
        close(false);
        selected = node;
        if (toggle) return;
        node.setAttribute('aria-expanded', 'true');
        const line = node.dataset.root === 'true' ? 'Основная сборка' : node.dataset.label;
        find('[data-selected-label]').textContent = node.dataset.major === 'true' ? line : 'Сохранение №' + node.dataset.number;
        find('[data-selected-date]').textContent = node.dataset.major === 'true' ? node.dataset.date : line + ' · ' + node.dataset.date;
        deleteButton.hidden = !node.dataset.delete;
        form.action = node.dataset.fork;
        form.reset();
        form.elements.number.value = node.dataset.number;
        find('[data-open-editor]').href = node.dataset.editor;
        actions.hidden = false;
        placeActions();
        find('[data-new]').focus({preventScroll:true});
    }
    nodes.forEach(node => node.addEventListener('click', () => choose(node)));
    find('[data-new]').addEventListener('click', () => {
        form.hidden = false;
        placeActions();
        form.elements.label.focus();
    });
    find('[data-pair]').addEventListener('click', () => {
        close(false);
        first = selected;
        first.setAttribute('data-first', '');
        prompt.textContent = 'Выбери вторую версию';
        cancel.hidden = false;
        selected.focus({preventScroll:true});
    });
    root.querySelectorAll('[data-close], [data-cancel]').forEach(button => button.addEventListener('click', () => close()));
    document.addEventListener('keydown', event => {
        if (!deletion.open && event.key === 'Escape' && (first || !result.hidden || !actions.hidden)) close();
    });
    document.addEventListener('pointerdown', event => {
        if (!deletion.open && !actions.hidden && !event.target.closest('#node-actions,[data-node]')) close(false);
    });
    window.addEventListener('resize', placeActions);
    window.addEventListener('scroll', placeActions, true);
    requestAnimationFrame(() => {
        scroll.scrollLeft = (scroll.scrollWidth - scroll.clientWidth) / 2;
        scroll.scrollTop = scroll.scrollHeight - scroll.clientHeight;
        if (!result.hidden) result.querySelector('[data-close]').focus({preventScroll:true});
    });
});