(()=>{'use strict';document.querySelectorAll('[data-confirm]').forEach(form=>form.addEventListener('submit',event=>{if(!confirm(form.dataset.confirm))event.preventDefault();}));const target=document.querySelector('[data-target-type]');if(target){const update=()=>document.querySelectorAll('[data-target]').forEach(el=>{el.hidden=el.dataset.target!==target.value;el.querySelectorAll('input,select').forEach(input=>input.disabled=el.hidden);});target.addEventListener('change',update);update();}document.querySelectorAll('.mod-picker').forEach(form=>{const select=form.querySelector('[data-mod-select]'),search=form.querySelector('[data-mod-search]'),rank=form.querySelector('[data-rank]');const options=Array.from(select.options).map(x=>x.cloneNode(true));let selected=select.value;const updateRank=()=>{const max=Number(select.selectedOptions[0]?.dataset.maxRank||0);const old=Number(rank.value||rank.dataset.current||0);rank.replaceChildren();for(let i=0;i<=max;i++){const opt=new Option(String(i),String(i));rank.add(opt);}rank.value=String(Math.min(old,max));};select.addEventListener('change',()=>{selected=select.value;updateRank();});search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase();select.replaceChildren();options.filter(x=>x.value==='0'||x.value===selected||x.textContent.toLocaleLowerCase().includes(query)).forEach(x=>select.add(x.cloneNode(true)));select.value=selected;});updateRank();});document.querySelectorAll('[data-copy-url]').forEach(button=>button.addEventListener('click',async()=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(location.href);else{const input=document.createElement('textarea');input.value=location.href;document.body.append(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw Error();}button.textContent='Ссылка скопирована ✓';button.setAttribute('aria-live','polite');}catch{prompt('Скопируй ссылку на билд:',location.href);}}));})();

document.querySelectorAll('[data-equipment-image]').forEach(image=>image.addEventListener('error',()=>{const fallback=document.createElement('span');fallback.textContent='◈';image.replaceWith(fallback);}));

document.querySelectorAll('[data-busy-form]').forEach(form=>form.addEventListener('submit',event=>{if(form.dataset.submitting==='true'){event.preventDefault();return;}form.dataset.submitting='true';const button=form.querySelector('button');button.disabled=true;button.textContent=button.dataset.busyLabel;button.setAttribute('aria-live','polite');}));

(()=>{const form=document.querySelector('[data-auto-form]');if(form){const type=form.querySelector('[data-target-type]'),goals=form.querySelector('[data-auto-goal]');const refresh=()=>{Array.from(goals.options).forEach(o=>{o.disabled=o.hidden=o.dataset.kind!=='both'&&o.dataset.kind!==type.value;});if(goals.selectedOptions[0]?.disabled)goals.value='balanced';};type.addEventListener('change',refresh);refresh();}document.querySelectorAll('[data-auto-confirm]').forEach(button=>button.form.addEventListener('submit',()=>{button.disabled=true;button.textContent='Сохраняем…';}));})();

(() => {
    const catalog = document.querySelector('[data-side-catalog]');
    if (!catalog) return;

    const initialMessage = catalog.querySelector('[data-catalog-status]').textContent;
    const status = catalog.querySelector('[data-catalog-status]');
    const cards = Array.from(catalog.querySelectorAll('[data-catalog-mod], [data-catalog-arcane]'));
    const slots = Array.from(document.querySelectorAll('[data-drop-slot], [data-drop-arcane]'));
    const allowed = new Map(slots.filter(slot => slot.matches('[data-drop-slot]')).map(slot => [
        slot,
        new Set(Array.from(slot.querySelector('[data-mod-select]').options, option => option.value))
    ]));
    const dragType = 'application/x-tenno-mod';
    let selected = null;
    let dragging = null;

    const key = card => card?.dataset.catalogMod ?? card?.dataset.catalogArcane;
    const accepts = (slot, card) => Boolean(card && (slot.matches('[data-drop-arcane]')
        ? card.dataset.catalogArcane
        : allowed.get(slot)?.has(card.dataset.catalogMod)));

    function highlight(card) {
        slots.forEach(slot => {
            slot.classList.toggle('accepts-mod', accepts(slot, card));
        });
    }

    function install(slot, card) {
        const id = key(card);
        if (card?.hidden || !id || catalog.closest('[data-draft-url]').dataset.busy === 'true') return;
        if (!accepts(slot, card)) {
            status.textContent = 'Карточка не подходит для этого слота.';
            return;
        }

        if (slot.matches('[data-drop-arcane]')) {
            const field = slot.querySelector('[data-build-arcane]');
            field.value = id;
            field.dispatchEvent(new Event('change'));
            return;
        }

        const form = slot.querySelector('.mod-picker');
        const search = form.querySelector('[data-mod-search]');
        const select = form.querySelector('[data-mod-select]');
        const rank = form.querySelector('[data-rank]');
        if (select.value === id) return;

        search.value = '';
        search.dispatchEvent(new Event('input'));
        select.value = id;
        select.dispatchEvent(new Event('change'));
        rank.value = '0';
        form.requestSubmit();
    }

    const searchField = catalog.querySelector('[data-catalog-search]');
    const typeField = catalog.querySelector('[data-catalog-type]');
    function filterCards() {
        const query = searchField.value.trim().toLocaleLowerCase();
        const type = typeField.value;
        cards.forEach(card => { const kind = card.dataset.catalogArcane ? 'arcane' : 'mod';
            card.hidden = card.dataset.installed === 'true' ||
                (type !== 'all' && kind !== type) || !card.textContent.toLocaleLowerCase().includes(query); });
        if (selected?.hidden) selected.click();
        status.textContent = cards.some(card => !card.hidden) ? initialMessage : 'Подходящих карточек нет.';
    }
    searchField.addEventListener('input', filterCards);
    typeField.addEventListener('change', filterCards);

    catalog.querySelector('[data-catalog-sort]').addEventListener('change', event => {
        const sort = event.target.value;
        const list = catalog.querySelector('.side-catalog-list');
        cards.sort((left, right) => {
            const a = left.dataset;
            const b = right.dataset;
            const comparison = sort === 'drain' ? Number(a.modDrain ?? Infinity) - Number(b.modDrain ?? Infinity)
                : sort === 'rank' ? Number(b.modRank ?? -1) - Number(a.modRank ?? -1)
                : sort === 'polarity' ? (a.modPolarity ?? '—').localeCompare(b.modPolarity ?? '—') : 0;
            return comparison || a.modName.localeCompare(b.modName);
        });
        list.append(...cards);
    });

    cards.forEach(card => {
        card.addEventListener('click', () => {
            selected = selected === card ? null : card;
            cards.forEach(item => item.setAttribute('aria-pressed', String(item === selected)));
            highlight(selected);
            status.textContent = selected
                ? 'Нажмите на подсвеченный слот.'
                : initialMessage;
        });
        card.addEventListener('dragstart', event => {
            dragging = card;
            event.dataTransfer.setData(dragType, key(card));
            event.dataTransfer.effectAllowed = 'copy';
            highlight(card);
        });
        card.addEventListener('dragend', () => {
            dragging = null;
            highlight(selected);
        });
    });

    slots.forEach(slot => {
        const surface = slot.querySelector('[data-slot-content]');
        surface.addEventListener('click', () => install(slot, selected));
        surface.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            install(slot, selected);
        });
        slot.addEventListener('dragover', event => {
            if (!accepts(slot, dragging)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
        });
        slot.addEventListener('drop', event => {
            if (!dragging || event.dataTransfer.getData(dragType) !== key(dragging)) return;
            event.preventDefault();
            install(slot, dragging);
        });
    });
})();

(() => {
    const save = document.querySelector('[data-save-draft]');
    if (!save) return;

    const board = save.closest('[data-draft-url]');
    const message = board.querySelector('[data-draft-status]');
    const slots = Array.from(board.querySelectorAll('[data-drop-slot]'));
    const cards = new Map(Array.from(board.querySelectorAll('[data-catalog-mod]'),
        card => [Number(card.dataset.catalogMod), card]));
    const token = board.querySelector('[name=__RequestVerificationToken]').value;
    const draft = new Map();
    const discard = board.querySelector('[data-discard-draft]');
    const plan = board.querySelector('[data-editor-plan]');
    const notes = board.querySelector('[data-plan-notes]');
    const formasLabel = document.querySelector('[data-build-formas]');
    const arcaneFields = Array.from(board.querySelectorAll('[data-build-arcane]'));
    const arcaneCards = new Map(Array.from(board.querySelectorAll('[data-catalog-arcane]'),
        card => [card.dataset.catalogArcane, card]));
    const readArcanes = () => [arcaneFields[0]?.value || null, arcaneFields[1]?.value || null];
    let arcanes = readArcanes();
    let savedArcanes = arcanes;
    let savedDraft;
    let formasCount = null;
    let overloaded = false;
    let version = board.dataset.buildVersion;
    let changed = false;
    let busy = false;

    function read(slot) {
        return {
            index: Number(slot.dataset.slotIndex),
            modId: Number(slot.querySelector('[data-mod-select]').value),
            rank: Number(slot.querySelector('[data-rank]').value),
            polarity: slot.querySelector('[name=polarity]').value
        };
    }

    function synchronizeSlot(slot, value) {
        const search = slot.querySelector('[data-mod-search]');
        const select = slot.querySelector('[data-mod-select]');
        search.value = '';
        search.dispatchEvent(new Event('input'));
        select.value = String(value.modId);
        select.dispatchEvent(new Event('change'));
        slot.querySelector('[data-rank]').value = String(value.rank);
        slot.querySelector('[name=polarity]').value = value.polarity;
    }

    function updateControls() {
        board.dataset.busy = String(busy);
        save.disabled = busy || !changed || overloaded;
        discard.disabled = busy || !changed;
        plan.querySelector('button').disabled = busy;
        board.querySelectorAll('.slot-controls select, [data-remove-mod], [data-build-arcane]')
            .forEach(control => { control.disabled = busy; });
    }

    function renderSlot(slot, value) {
        const card = cards.get(value.modId);
        const content = slot.querySelector('[data-slot-content]');
        const name = document.createElement('h3');
        name.textContent = card?.dataset.modName ?? 'Свободный слот';
        content.replaceChildren();
        const image = card?.querySelector('img');
        if (image) {
            const preview = image.cloneNode();
            preview.className = 'installed-mod-image';
            preview.addEventListener('error', () => preview.remove());
            content.append(preview);
        }
        content.append(name);
        if (card) {
            const rank = document.createElement('p');
            rank.textContent = 'Ранг ' + value.rank;
            content.append(rank);
            const effects = JSON.parse(card.dataset.modRankEffects || '[]');
            const description = effects[value.rank] ?? card.dataset.modDescription;
            if (description?.trim()) {
                const details = document.createElement('p');
                details.className = 'mod-description preline';
                details.textContent = description;
                content.append(details);
            }
        }
        slot.classList.toggle('equipped', Boolean(card));
        slot.querySelector('[data-remove-mod]').hidden = !card;
        slot.querySelector('[data-slot-polarity]').textContent = value.polarity;
    }

    function renderArcanes() {
        arcaneFields.forEach((field, index) => {
            const value = arcanes[index];
            const slot = field.closest('[data-drop-arcane]');
            const surface = slot.querySelector('[data-slot-content]');
            const image = arcaneCards.get(value)?.querySelector('img');
            const name = document.createElement('h3');
            name.textContent = value ?? 'Свободный слот';
            surface.replaceChildren();
            if (image) {
                const preview = image.cloneNode();
                preview.className = 'installed-mod-image';
                preview.addEventListener('error', () => preview.remove());
                surface.append(preview);
            }
            surface.append(name);
            slot.querySelector('[data-remove-arcane]').hidden = !value;
        });
        arcaneCards.forEach((card, name) => { card.dataset.installed = String(arcanes.includes(name)); });
        refreshCatalog();
    }

    function refreshCatalog() {
        const families = new Set(Array.from(draft.values(), slot => cards.get(slot.modId)?.dataset.modFamily));
        const catalogSearch = board.querySelector('[data-catalog-search]');
        cards.forEach(card => {
            card.dataset.installed = String(families.has(card.dataset.modFamily));
            if (card.dataset.installed === 'true' && card.getAttribute('aria-pressed') === 'true') card.click();
        });
        catalogSearch.dispatchEvent(new Event('input'));
    }

    function renderStats(stats) {
        refreshCatalog();
        const warnings = board.querySelector('[data-stat-warnings]');
        warnings.hidden = !stats.warnings.length;
        warnings.querySelector('ul').replaceChildren(...stats.warnings.map(text => {
            const item = document.createElement('li');
            item.textContent = text;
            return item;
        }));
        overloaded = stats.usedCapacity > stats.capacity;
        const capacity = board.querySelector('[data-draft-capacity] strong');
        capacity.textContent = stats.usedCapacity + ' / ' + stats.capacity;
        capacity.classList.toggle('over-capacity', stats.usedCapacity > stats.capacity);
        const progress = board.querySelector('[data-testid=build-statistics] progress');
        progress.max = stats.capacity;
        progress.value = Math.min(stats.usedCapacity, stats.capacity);

        board.querySelectorAll('[data-stat]').forEach(item => {
            const key = item.dataset.stat;
            let value = stats[key[0].toLowerCase() + key.slice(1)];
            if (typeof value !== 'number') return;
            const chance = key.endsWith('Chance');
            const percent = chance || key.startsWith('Ability');
            if (chance) value *= 100;
            item.textContent = value.toLocaleString('ru', { maximumFractionDigits: 2 }) +
                (percent ? '%' : key === 'CriticalMultiplier' ? '×' : key === 'ReloadTime' ? ' с' : '');
        });
    }

    async function request(url, payload) {
        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': token },
            body: JSON.stringify({ version, ...payload })
        });
        if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) {
            const detail = response.headers.get('content-type')?.startsWith('text/plain')
                ? await response.text() : '';
            throw new Error(detail || 'Не удалось обновить сборку. Проверьте вход и повторите попытку.');
        }
        return response.json();
    }

    const send = (configuration, saving, selectedArcanes = arcanes) => request(board.dataset.draftUrl, {
        slots: Array.from(configuration.values()), save: saving, formasCount, arcanes: selectedArcanes
    });

    function renderConfiguration(configuration, stats) {
        for (const slot of slots) {
            const value = configuration.get(Number(slot.dataset.slotIndex));
            draft.set(value.index, value);
            synchronizeSlot(slot, value);
            renderSlot(slot, value);
        }
        renderStats(stats);
    }

    slots.forEach(slot => {
        const rank = slot.querySelector('[data-rank]');
        const polarity = slot.querySelector('[name=polarity]');
        const select = slot.querySelector('[data-mod-select]');
        rank.addEventListener('change', () => rank.form.requestSubmit());
        polarity.addEventListener('change', () => polarity.form.requestSubmit());
        slot.querySelector('[data-remove-mod]').addEventListener('click', () => {
            select.value = '0';
            select.dispatchEvent(new Event('change'));
            select.form.requestSubmit();
        });
        const start = read(slot);
        draft.set(start.index, start);
        slot.querySelectorAll('form').forEach(form => form.addEventListener('submit', async event => {
            event.preventDefault();
            if (busy) return;
            const candidate = read(slot);
            const previous = draft.get(candidate.index);
            const update = form.matches('.mod-picker')
                ? { ...previous, modId: candidate.modId, rank: candidate.rank }
                : { ...previous, polarity: candidate.polarity };
            const configuration = new Map(draft).set(update.index, update);
            busy = true;
            updateControls();
            try {
                const stats = await send(configuration, false);
                draft.set(update.index, update);
                renderSlot(slot, update);
                renderStats(stats);
                if (update.modId > 0 && update.modId !== previous.modId) {
                    board.dispatchEvent(new CustomEvent("workbench:mod-installed", { detail: { slot } }));
                }
                changed = true;
                message.textContent = stats.usedCapacity > stats.capacity
                    ? 'Перегрузка на ' + (stats.usedCapacity - stats.capacity) + '. Освободите вместимость перед сохранением.'
                    : 'Черновик обновлён.';
            } catch (error) {
                synchronizeSlot(slot, previous);
                message.textContent = error.message;
            } finally {
                busy = false;
                updateControls();
            }
        }));
    });

    arcaneFields.forEach(field => field.addEventListener('change', async () => {
        const next = readArcanes();
        if (next[0] && next[0] === next[1]) {
            arcaneFields.forEach((input, index) => { input.value = arcanes[index] ?? ''; });
            message.textContent = 'Один аркан нельзя поставить в оба слота.';
            return;
        }
        const previous = arcanes;
        arcanes = next;
        busy = true;
        updateControls();
        try {
            renderStats(await send(draft, false));
            renderArcanes();
            changed = true;
            message.textContent = 'Мистификаторы изменены в черновике.';
        } catch (error) {
            arcanes = previous;
            arcaneFields.forEach((input, index) => { input.value = arcanes[index] ?? ''; });
            message.textContent = error.message;
        } finally {
            busy = false;
            updateControls();
        }
    }));

    arcaneFields.forEach(field => {
        field.closest('[data-drop-arcane]').querySelector('[data-remove-arcane]').addEventListener('click', () => {
            if (busy) return;
            field.value = '';
            field.dispatchEvent(new Event('change'));
        });
    });
    savedDraft = new Map(draft);
    renderArcanes();

    plan.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        if (!window.confirm('Заполнить черновик автоподбором? Текущие моды и полярности в редакторе будут заменены.')) return;
        busy = true;
        updateControls();
        try {
            const fields = new FormData(plan);
            const result = await request(board.dataset.planUrl, {
                goal: fields.get('goal'), maxFormas: Number(fields.get('maxFormas')), arcanes
            });
            renderConfiguration(new Map(result.slots.map(slot => [slot.index, slot])), result.stats);
            formasCount = result.formasCount;
            if (formasLabel) formasLabel.textContent = formasCount;
            notes.replaceChildren(...result.notes.map(note => {
                const item = document.createElement('li');
                item.textContent = note;
                return item;
            }));
            notes.hidden = !result.notes.length;
            changed = true;
            message.textContent = 'Подбор в черновике. Проверьте моды и сохраните сборку.';
        } catch (error) {
            message.textContent = error.message;
        } finally {
            busy = false;
            updateControls();
        }
    });

    let savedFormas = formasLabel?.textContent;
    discard.addEventListener('click', async () => {
        if (busy || !changed || !window.confirm('Сбросить несохранённый черновик?')) return;
        busy = true;
        updateControls();
        try {
            renderConfiguration(savedDraft, await send(savedDraft, false, savedArcanes));
            arcanes = savedArcanes;
            arcaneFields.forEach((field, index) => { field.value = arcanes[index] ?? ''; });
            renderArcanes();
            formasCount = null;
            if (formasLabel) formasLabel.textContent = savedFormas;
            notes.hidden = true;
            changed = false;
            message.textContent = 'Восстановлена сохранённая сборка.';
        } catch (error) {
            message.textContent = error.message;
        } finally {
            busy = false;
            updateControls();
        }
    });

    save.addEventListener('click', async () => {
        if (busy || !changed) return;
        busy = true;
        updateControls();
        try {
            const result = await send(draft, true);
            version = result.version;
            savedDraft = new Map(draft);
            savedArcanes = arcanes;
            savedFormas = formasLabel?.textContent;
            formasCount = null;
            renderStats(result.stats);
            changed = false;
            message.textContent = 'Сборка сохранена.';
        } catch (error) {
            message.textContent = error.message;
        } finally {
            busy = false;
            updateControls();
        }
    });
    window.addEventListener('beforeunload', event => {
        if (changed) event.preventDefault();
    });
})();

document.querySelectorAll('[data-quota-reset]').forEach(time => {
    const date = new Date(time.dateTime);
    if (!Number.isNaN(date.valueOf())) {
        time.textContent = date.toLocaleString('ru', {
            day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit'
        }) + ' по вашему времени';
    }
});
