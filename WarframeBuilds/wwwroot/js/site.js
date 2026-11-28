(()=>{'use strict';document.querySelectorAll('[data-confirm]').forEach(form=>form.addEventListener('submit',event=>{if(!confirm(form.dataset.confirm))event.preventDefault();}));const target=document.querySelector('[data-target-type]');if(target){const update=()=>document.querySelectorAll('[data-target]').forEach(el=>{el.hidden=el.dataset.target!==target.value;el.querySelectorAll('input,select').forEach(input=>input.disabled=el.hidden);});target.addEventListener('change',update);update();}document.querySelectorAll('.mod-picker').forEach(form=>{const select=form.querySelector('[data-mod-select]'),search=form.querySelector('[data-mod-search]'),rank=form.querySelector('[data-rank]');const options=Array.from(select.options).map(x=>x.cloneNode(true));let selected=select.value;const updateRank=()=>{const max=Number(select.selectedOptions[0]?.dataset.maxRank||0);const old=Number(rank.value||rank.dataset.current||0);rank.replaceChildren();for(let i=0;i<=max;i++){const opt=new Option(String(i),String(i));rank.add(opt);}rank.value=String(Math.min(old,max));};select.addEventListener('change',()=>{selected=select.value;updateRank();});search.addEventListener('input',()=>{const query=search.value.trim().toLocaleLowerCase();select.replaceChildren();options.filter(x=>x.value==='0'||x.value===selected||x.textContent.toLocaleLowerCase().includes(query)).forEach(x=>select.add(x.cloneNode(true)));select.value=selected;});updateRank();});document.querySelectorAll('[data-copy-url]').forEach(button=>button.addEventListener('click',async()=>{try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(location.href);else{const input=document.createElement('textarea');input.value=location.href;document.body.append(input);input.select();const copied=document.execCommand('copy');input.remove();if(!copied)throw Error();}button.textContent='Ссылка скопирована ✓';button.setAttribute('aria-live','polite');}catch{prompt('Скопируй ссылку на билд:',location.href);}}));})();

document.querySelectorAll('[data-equipment-image]').forEach(image=>image.addEventListener('error',()=>{const fallback=document.createElement('span');fallback.textContent='◈';image.replaceWith(fallback);}));

document.querySelectorAll('[data-busy-form]').forEach(form=>form.addEventListener('submit',event=>{if(form.dataset.submitting==='true'){event.preventDefault();return;}form.dataset.submitting='true';const button=form.querySelector('button');button.disabled=true;button.textContent=button.dataset.busyLabel;button.setAttribute('aria-live','polite');}));

(()=>{const form=document.querySelector('[data-auto-form]');if(form){const type=form.querySelector('[data-target-type]'),goals=form.querySelector('[data-auto-goal]');const refresh=()=>{Array.from(goals.options).forEach(o=>{o.disabled=o.hidden=o.dataset.kind!=='both'&&o.dataset.kind!==type.value;});if(goals.selectedOptions[0]?.disabled)goals.value='balanced';};type.addEventListener('change',refresh);refresh();}document.querySelectorAll('[data-auto-confirm]').forEach(button=>button.form.addEventListener('submit',()=>{button.disabled=true;button.textContent='Сохраняем…';}));})();

(() => {
    const dialog = document.querySelector('[data-mod-library]');
    if (!dialog || typeof dialog.showModal !== 'function') return;

    const title = dialog.querySelector('h2');
    const mount = dialog.querySelector('[data-library-editor]');
    let restore = null;

    dialog.querySelector('[data-close-library]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        restore?.();
        restore = null;
    });

    document.querySelectorAll('.slot-editor').forEach(editor => {
        const trigger = editor.querySelector('summary');
        const form = editor.querySelector('.mod-picker');
        const select = form.querySelector('[data-mod-select]');
        const options = Array.from(select.options);
        const search = form.querySelector('[data-mod-search]');

        trigger.setAttribute('aria-haspopup', 'dialog');
        trigger.addEventListener('click', event => {
            event.preventDefault();
            const rank = form.querySelector('[data-rank]');
            const active = select.value;
            const savedRank = rank.value;
            const forms = Array.from(editor.querySelectorAll('form'));
            const results = document.createElement('div');
            const status = document.createElement('p');
            const selectLabel = select.closest('label');
            results.className = 'mod-library-results';
            results.setAttribute('aria-label', 'Совместимые моды');
            status.className = 'muted';
            status.setAttribute('role', 'status');

            const render = () => {
                const query = search.value.trim().toLocaleLowerCase();
                const matches = options.filter(option => option.value !== '0' &&
                    option.textContent.toLocaleLowerCase().includes(query));
                results.replaceChildren();
                status.textContent = matches.length ? 'Найдено: ' + matches.length : 'Подходящих модов нет';
                const selectable = active === '0' ? matches : [options[0], ...matches];
                for (const option of selectable) {
                    const card = document.createElement('button');
                    card.type = 'button';
                    card.className = 'mod-library-card';
                    card.textContent = option.textContent;
                    card.setAttribute('aria-pressed', String(select.value === option.value));
                    card.addEventListener('click', () => {
                        select.value = option.value;
                        select.dispatchEvent(new Event('change', { bubbles: true }));
                        results.querySelectorAll('button').forEach(button => {
                            button.setAttribute('aria-pressed', String(button === card));
                        });
                    });
                    results.append(card);
                }
            };

            title.textContent = editor.dataset.slotName + ' · Библиотека модов';
            mount.append(...forms);
            selectLabel.hidden = true;
            selectLabel.before(status, results);
            search.addEventListener('input', render);
            render();
            // The server still validates the selected rank and capacity on submit.
            const apply = form.querySelector('button[type=submit], button:not([type])');
            apply.disabled = select.value === '0' && active === '0';
            const updateApply = () => { apply.disabled = select.value === '0' && active === '0'; };
            select.addEventListener('change', updateApply);
            restore = () => {
                search.removeEventListener('input', render);
                select.removeEventListener('change', updateApply);
                search.value = '';
                search.dispatchEvent(new Event('input', { bubbles: true }));
                select.value = active;
                select.dispatchEvent(new Event('change', { bubbles: true }));
                rank.value = savedRank;
                apply.disabled = false;
                selectLabel.hidden = false;
                status.remove();
                results.remove();
                editor.append(...forms);
                trigger.focus();
            };
            dialog.showModal();
            search.focus();
        });
    });
})();
