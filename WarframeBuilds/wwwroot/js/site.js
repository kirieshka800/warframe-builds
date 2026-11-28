(()=>{'use strict';document.querySelectorAll('[data-confirm]').forEach(form=>form.addEventListener('submit',event=>{if(!confirm(form.dataset.confirm))event.preventDefault();}));const target=document.querySelector('[data-target-type]');if(target){const update=()=>document.querySelectorAll('[data-target]').forEach(el=>{el.hidden=el.dataset.target!==target.value;el.querySelectorAll('input,select').forEach(input=>input.disabled=el.hidden);});target.addEventListener('change',update);update();}document.querySelectorAll('.mod-picker').forEach(form=>{const select=form.querySelector('[data-mod-select]'),search=form.querySelector('[data-mod-search]'),rank=form.querySelector('[data-rank]');const options=Array.from(select.options).map(x=>x.cloneNode(true));let selected=select.value;const updateRank=()=>{const max=Number(select.selectedOptions[0]?.dataset.maxRank||0);const old=Number(rank.value||rank.dataset.current||0);rank.replaceChildren();for(let i=0;i<=max;i++){const opt=new Option(String(i),String(i));rank.add(opt);}rank.value=String(Math.min(old,max));};select.addEventListener('change',()=>{selected=select.value;updateRank();});search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase();select.replaceChildren();options.filter(x=>x.value==='0'||x.value===selected||x.textContent.toLocaleLowerCase().includes(query)).forEach(x=>select.add(x.cloneNode(true)));select.value=selected;});updateRank();});document.querySelectorAll('[data-copy-url]').forEach(button=>button.addEventListener('click',async()=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(location.href);else{const input=document.createElement('textarea');input.value=location.href;document.body.append(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw Error();}button.textContent='Ссылка скопирована ✓';button.setAttribute('aria-live','polite');}catch{prompt('Скопируй ссылку на билд:',location.href);}}));})();

document.querySelectorAll('[data-equipment-image]').forEach(image=>image.addEventListener('error',()=>{const fallback=document.createElement('span');fallback.textContent='◈';image.replaceWith(fallback);}));

document.querySelectorAll('[data-busy-form]').forEach(form=>form.addEventListener('submit',event=>{if(form.dataset.submitting==='true'){event.preventDefault();return;}form.dataset.submitting='true';const button=form.querySelector('button');button.disabled=true;button.textContent=button.dataset.busyLabel;button.setAttribute('aria-live','polite');}));

(()=>{const form=document.querySelector('[data-auto-form]');if(form){const type=form.querySelector('[data-target-type]'),goals=form.querySelector('[data-auto-goal]');const refresh=()=>{Array.from(goals.options).forEach(o=>{o.disabled=o.hidden=o.dataset.kind!=='both'&&o.dataset.kind!==type.value;});if(goals.selectedOptions[0]?.disabled)goals.value='balanced';};type.addEventListener('change',refresh);refresh();}document.querySelectorAll('[data-auto-confirm]').forEach(button=>button.form.addEventListener('submit',()=>{button.disabled=true;button.textContent='Сохраняем…';}));})();

(() => {
    const catalog = document.querySelector('[data-side-catalog]');
    if (!catalog) return;

    const initialMessage = catalog.querySelector('[data-catalog-status]').textContent;
    const status = catalog.querySelector('[data-catalog-status]');
    const cards = Array.from(catalog.querySelectorAll('[data-catalog-mod]'));
    const slots = Array.from(document.querySelectorAll('[data-drop-slot]'));
    const allowed = new Map(slots.map(slot => [
        slot,
        new Set(Array.from(slot.querySelector('[data-mod-select]').options, option => option.value))
    ]));
    const dragType = 'application/x-tenno-mod';
    let selected = null;
    let dragging = null;
    let pending = false;

    function highlight(card) {
        const id = card?.dataset.catalogMod;
        slots.forEach(slot => {
            slot.classList.toggle('accepts-mod', Boolean(id && allowed.get(slot).has(id)));
        });
    }

    function install(slot, card) {
        const id = card?.dataset.catalogMod;
        if (!id || pending) return;
        if (!allowed.get(slot).has(id)) {
            status.textContent = 'Этот мод не подходит для выбранного слота.';
            return;
        }

        const form = slot.querySelector('.mod-picker');
        const search = form.querySelector('[data-mod-search]');
        const select = form.querySelector('[data-mod-select]');
        const rank = form.querySelector('[data-rank]');
        if (select.value === id) {
            status.textContent = 'Этот мод уже установлен в данном слоте.';
            return;
        }

        search.value = '';
        search.dispatchEvent(new Event('input'));
        select.value = id;
        select.dispatchEvent(new Event('change'));
        rank.value = '0';
        pending = true;
        status.textContent = 'Устанавливаем мод…';
        form.requestSubmit();
    }

    catalog.querySelector('[data-catalog-search]').addEventListener('input', event => {
        const query = event.target.value.trim().toLocaleLowerCase();
        cards.forEach(card => { card.hidden = !card.textContent.toLocaleLowerCase().includes(query); });
        status.textContent = cards.some(card => !card.hidden) ? initialMessage : 'Подходящих модов нет.';
    });

    cards.forEach(card => {
        card.addEventListener('click', () => {
            selected = selected === card ? null : card;
            cards.forEach(item => item.setAttribute('aria-pressed', String(item === selected)));
            slots.forEach(slot => { slot.querySelector('[data-place-mod]').hidden = !selected; });
            highlight(selected);
            status.textContent = selected
                ? 'Выберите «Поставить сюда» в подходящем слоте.'
                : initialMessage;
        });
        card.addEventListener('dragstart', event => {
            dragging = card;
            event.dataTransfer.setData(dragType, card.dataset.catalogMod);
            event.dataTransfer.effectAllowed = 'copy';
            highlight(card);
        });
        card.addEventListener('dragend', () => {
            dragging = null;
            highlight(selected);
        });
    });

    slots.forEach(slot => {
        slot.querySelector('[data-place-mod]').addEventListener('click', () => install(slot, selected));
        slot.addEventListener('dragover', event => {
            if (!dragging || !allowed.get(slot).has(dragging.dataset.catalogMod)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
        });
        slot.addEventListener('drop', event => {
            if (!dragging || event.dataTransfer.getData(dragType) !== dragging.dataset.catalogMod) return;
            event.preventDefault();
            install(slot, dragging);
        });
    });
})();
