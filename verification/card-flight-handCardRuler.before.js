const controllers = new WeakMap();
const toBool = value => value === true || value === 1 || value === 'true';
const PATCH = Symbol('leiOlHandCardRuler');

export function nearestHandCard(centers, x) {
    let index = -1, distance = Infinity;
    centers.forEach((center, i) => { if (Math.abs(center - x) < distance) { distance = Math.abs(center - x); index = i; } });
    return index;
}

function cardCenter(rect) {
    return rect.left + rect.width / 2;
}

export function installHandCardRuler({ lib, game, ui, get, _status: status, config = {}, document = globalThis.document }) {
    if (controllers.has(lib)) return controllers.get(lib);
    const window = document.defaultView, key = 'extension_雷的ol_handCardRuler';
    let enabled = toBool(lib.config?.[key] ?? config.handCardRuler ?? true), disposed = false;
    let frame = null, timer = null, panel = null, thumb = null, state = null, drag = null, lastSelected = [];
    const labels = new Map(), placements = new WeakMap(), restore = [];
    let rectScale = 1;
    function readRectScale() {
        const existing = lib.__leiOlSblucunVfxViewportMetrics?.();
        if (existing?.rectScale > 0) return existing.rectScale;
        // 与现有视口工具相同：旧 WebView 的 DOMRect 可能计入 transform 却漏计 body zoom。
        const body = document.body, style = window.getComputedStyle(body);
        let zoom = parseFloat(style.zoom) || 1;
        if (style.zoom.endsWith('%')) zoom /= 100;
        const matrix = style.transform.match(/^matrix\(([^)]+)\)$/)?.[1].split(',').map(Number);
        const transform = matrix ? Math.hypot(matrix[0], matrix[1]) : 1;
        const reported = body.offsetWidth ? body.getBoundingClientRect().width / body.offsetWidth : zoom * transform;
        return Math.abs(zoom - 1) > .0001 && Math.abs(reported / transform - 1) < .01 ? zoom : 1;
    }
    function screenRect(node) {
        const rect = node.getBoundingClientRect();
        return { left: rect.left * rectScale, right: rect.right * rectScale, top: rect.top * rectScale, width: rect.width * rectScale, height: rect.height * rectScale };
    }
    function localChoice() {
        const event = status.event;
        return !disposed && enabled && !status.video && !status.auto && !status.over && !game.observe
            && event?.player === game.me && !event.finished && event.isMine?.() && typeof event.filterCard === 'function';
    }
    function restoreHover() {
        if (drag && ui._handcardHover === drag.preview) ui._handcardHover = drag.previousHover;
    }
    function stopDrag() {
        if (!drag) return;
        const current = drag;
        restoreHover();
        drag = null;
        current.hand.classList.remove('lei-ol-ruler-dragging');
        if (thumb?.hasPointerCapture?.(current.id)) thumb.releasePointerCapture(current.id);
    }
    function hide(reset = false) {
        window.clearTimeout(timer); timer = null;
        stopDrag();
        if (panel) panel.hidden = true;
        if (reset) { state = null; lastSelected = []; }
    }
    function clear() {
        hide(true);
        panel?.remove(); panel = thumb = null;
        for (const label of labels.values()) label.remove();
        labels.clear();
        if (frame != null) window.cancelAnimationFrame(frame);
        frame = null;
    }
    function schedule() {
        if (!disposed && enabled && frame == null) frame = window.requestAnimationFrame(tick);
    }
    function scenes() {
        rectScale = readRectScale();
        const player = game.me;
        if (!player || status.video || status.over || game.observe) return [];
        const all = player.getCards('h');
        return [...new Set([player.node?.handcards1, player.node?.handcards2])].filter(Boolean).flatMap(hand => {
            if (!hand.isConnected || hand.querySelector('.card[data-temp-card="true"]')) return [];
            const cards = all.filter(card => card.parentNode === hand && !card.classList.contains('removing') && !card.classList.contains('glows'));
            if (cards.length < 2) return [];
            const rects = cards.map(screenRect);
            if (!rects[0].height || !rects[0].width) return [];
            const container = hand === ui.handcards1 ? ui.handcards1Container : hand.parentElement;
            const area = container && screenRect(container);
            if (!area?.width) return [];
            const unit = rects[0].height / 174;
            const handRect = screenRect(hand), zoom = hand.offsetWidth ? handRect.width / hand.offsetWidth : 1;
            const wood = hand.classList.contains('lei-ol-muniu-hand') ? (parseFloat(hand.style.getPropertyValue('--lei-ol-muniu-width')) || 0) * zoom + 15 * unit : 0;
            const left = area.left + wood, right = area.right;
            // APK 中的 minCard 是外部配置；适配采用其明确的“露出不超过40%牌宽”拥挤条件。
            let step = Infinity;
            for (let i = 1; i < rects.length; i++) step = Math.min(step, Math.max(0, rects[i].left - rects[i - 1].left));
            const crowded = step <= rects[0].width * .4 + .5;
            return [{ hand, cards, rects, left, right, unit, crowded, top: Math.max(...rects.map(rect => rect.top)) }];
        });
    }
    function updateNames(list) {
        const keep = new Set();
        const units = new Map(list.flatMap(scene => scene.cards.map(card => [card, String(card.offsetHeight / 174)])));
        for (const scene of list) {
            if (!scene.crowded) continue;
            for (const card of scene.cards.slice(0, -1)) {
                if (card === state?.focus || card.classList.contains('infohidden') || card.classList.contains('blank')) continue;
                keep.add(card);
                let label = labels.get(card);
                if (!label) {
                    label = document.createElement('div'); label.className = 'lei-ol-crowded-name'; label.setAttribute('aria-hidden', 'true');
                    card.append(label); labels.set(card, label);
                }
                const name = get.name(card), nature = get.nature?.(card);
                const text = name === 'sha' && nature ? `${get.translation(nature)}${get.translation(name)}` : get.translation(name);
                if (label.textContent !== text) label.textContent = text;
                const unit = units.get(card);
                if (label.style.getPropertyValue('--crowded-unit') !== unit) label.style.setProperty('--crowded-unit', unit);
            }
        }
        for (const [card, label] of labels) if (!keep.has(card)) { label.remove(); labels.delete(card); }
    }
    function fadeLater() {
        window.clearTimeout(timer);
        timer = window.setTimeout(() => { timer = null; hide(); }, 2500);
    }
    function createPanel() {
        if (panel) {
            // clearArena可移除面板而不卸载扩展；复用节点时恢复到当前牌桌。
            if (panel.parentNode !== ui.arena) ui.arena.append(panel);
            return;
        }
        panel = document.createElement('div'); panel.className = 'lei-ol-hand-ruler'; panel.hidden = true;
        const rail = document.createElement('div'); rail.className = 'lei-ol-hand-ruler-track';
        thumb = document.createElement('button'); thumb.type = 'button'; thumb.className = 'lei-ol-hand-ruler-thumb';
        thumb.setAttribute('aria-label', '拖动选择手牌');
        panel.append(rail, thumb); ui.arena.append(panel);
        thumb.addEventListener('pointerdown', startDrag);
        thumb.addEventListener('lostpointercapture', cancelDrag);
        thumb.addEventListener('click', event => { event.preventDefault(); event.stopPropagation(); });
    }
    function position(scene) {
        if (!panel || !ui.arena?.offsetWidth) return;
        const area = screenRect(ui.arena), sx = area.width / ui.arena.offsetWidth, sy = area.height / ui.arena.offsetHeight;
        const width = scene.right - scene.left;
        const placement = { left: `${(scene.left - area.left) / sx}px`, top: `${(scene.top + 58 * scene.unit - area.top) / sy}px`, width: `${width / sx}px`, height: `${50 * scene.unit / sy}px` };
        const previous = placements.get(panel);
        for (const [key, value] of Object.entries(placement)) if (previous?.[key] !== value) panel.style[key] = value;
        placements.set(panel, placement);
        const variables = { '--ruler-x-unit': `${scene.unit / sx}px`, '--ruler-y-unit': `${scene.unit / sy}px`,
            '--ruler-track-left': `${(cardCenter(scene.rects[0]) - scene.left) / sx}px`,
            '--ruler-track-right': `${(scene.right - cardCenter(scene.rects.at(-1))) / sx}px` };
        for (const [key, value] of Object.entries(variables)) if (panel.style.getPropertyValue(key) !== value) panel.style.setProperty(key, value);
        const index = scene.cards.indexOf(drag?.preview || state?.focus);
        if (index >= 0) {
            const left = `${(cardCenter(scene.rects[index]) - scene.left) / sx}px`;
            if (placements.get(thumb) !== left) { thumb.style.left = left; placements.set(thumb, left); }
        }
    }
    function refresh() {
        if (!enabled || disposed) return clear();
        const list = scenes();
        if (!localChoice() || state && (state.event !== status.event || !state.focus?.isConnected)) hide(true);
        const selected = (ui.selected?.cards || []).filter(card => list.some(scene => scene.cards.includes(card)));
        if (localChoice()) {
            const added = selected.filter(card => !lastSelected.includes(card));
            if (added.length) {
                const focus = added.at(-1), scene = list.find(scene => scene.cards.includes(focus));
                state = { focus, hand: scene.hand, event: status.event };
                if (scene.crowded && scene.right - scene.left > 130 * scene.unit) { createPanel(); panel.hidden = false; fadeLater(); }
            } else if (lastSelected.some(card => !selected.includes(card)) && !drag) hide(true);
            lastSelected = selected.slice();
        }
        const active = list.find(scene => scene.hand === state?.hand);
        if (state && (!active?.crowded || !active.cards.includes(state.focus))) hide(true);
        updateNames(list);
        if (panel && !panel.hidden && active) position(active);
    }
    function tick() {
        frame = null; refresh();
        if (!disposed && enabled && (labels.size || panel && !panel.hidden)) schedule();
    }
    function expand(card) {
        if (!state) return;
        state.focus = card;
        if (drag) { ui._handcardHover = card; drag.preview = card; }
        const layout = globalThis.decadeUI?.layout;
        if (layout?.updateHand) layout.updateHand(); else ui.updatehl?.();
        schedule();
    }
    function startDrag(event) {
        if (event.button !== 0 || !localChoice() || !state) return;
        const scene = scenes().find(scene => scene.hand === state.hand);
        const index = scene?.cards.indexOf(state.focus);
        if (!scene?.crowded || index < 0) return;
        event.preventDefault(); event.stopPropagation();
        window.clearTimeout(timer); timer = null;
        // 冻结按下时的命中刻度，显示位置仍跟随预览牌展开后的实际中心。
        const width = scene.right - scene.left;
        drag = { id: event.pointerId, event: status.event, hand: state.hand, preview: state.focus, previousHover: ui._handcardHover,
            cards: scene.cards, stops: scene.rects.map(rect => (cardCenter(rect) - scene.left) / width),
            grabOffset: (event.clientX - cardCenter(scene.rects[index])) / width };
        drag.hand.classList.add('lei-ol-ruler-dragging');
        thumb.setPointerCapture?.(event.pointerId);
    }
    function moveDrag(event) {
        if (!drag || event.pointerId !== drag.id) return;
        event.preventDefault(); event.stopPropagation();
        if (!localChoice() || drag.event !== status.event) return hide(true);
        const scene = scenes().find(scene => scene.hand === drag.hand);
        if (!scene?.crowded || scene.cards.length !== drag.cards.length || scene.cards.some((card, index) => card !== drag.cards[index])) return hide(true);
        const x = (event.clientX - scene.left) / (scene.right - scene.left) - drag.grabOffset;
        const index = nearestHandCard(drag.stops, x);
        if (scene.cards[index] !== drag.preview) expand(scene.cards[index]);
    }
    function endDrag(event) {
        if (!drag || event.pointerId !== drag.id) return;
        event.preventDefault(); event.stopPropagation();
        const current = drag, card = current.preview;
        stopDrag();
        if (!localChoice() || current.event !== status.event || card.parentNode !== current.hand) return hide(true);
        // 只在松手时走原生点击；合法性、单选替换、多选上限及自动确认均保持本体流程。
        if (!card.classList.contains('selected')) {
            const clicked = status.clicked;
            try { ui.click.card.call(card, event); } finally { status.clicked = clicked; }
        }
        refresh();
        if (state) fadeLater();
    }
    function cancelDrag(event) {
        if (!drag || event.pointerId != null && event.pointerId !== drag.id) return;
        const selected = ui.selected?.cards?.at(-1);
        stopDrag();
        if (state && selected?.parentNode === state.hand) expand(selected); else hide(true);
        if (state) fadeLater();
    }
    function wrap(owner, name) {
        const original = owner?.[name];
        if (typeof original !== 'function' || original[PATCH]) return;
        const wrapped = function(...args) { const result = original.apply(this, args); schedule(); return result; };
        wrapped[PATCH] = true; owner[name] = wrapped;
        restore.push(() => { if (owner[name] === wrapped) owner[name] = original; });
    }
    function install() {
        if (disposed) return;
        wrap(ui, 'updatehl'); wrap(globalThis.decadeUI?.layout, 'updateHand');
        wrap(game, 'swapPlayer'); wrap(game, 'swapControl');
        const original = ui.getSpreadOffset;
        if (typeof original === 'function' && !original[PATCH]) {
            const wrapped = function(cards, options = {}) {
                const result = original.apply(this, arguments), index = cards.indexOf(state?.focus);
                if (!enabled || disposed || !localChoice() || index < 0) return result;
                if (!drag && ui._handcardHover && ui._handcardHover !== state.focus && cards.includes(ui._handcardHover)) return result;
                const width = options.cardWidth || 112, margin = options.currentMargin || width;
                if (margin >= width - 2) return result;
                return { spreadIndex: index, spreadLeft: Math.round((width - margin) * .2), spreadRight: width - margin };
            };
            wrapped[PATCH] = true; ui.getSpreadOffset = wrapped;
            restore.push(() => { if (ui.getSpreadOffset === wrapped) ui.getSpreadOffset = original; });
        }
        schedule();
    }
    const check = () => { refresh(); schedule(); };
    const uncheck = (event, types = []) => { if (!types.length || types.includes('card')) hide(true); schedule(); };
    lib.hooks.checkEnd.push(check); lib.hooks.uncheckEnd.push(uncheck);
    document.addEventListener('pointermove', moveDrag, true);
    document.addEventListener('pointerup', endDrag, true);
    document.addEventListener('pointercancel', cancelDrag, true);
    window.addEventListener('blur', cancelDrag);
    const resize = new window.ResizeObserver(schedule); resize.observe(document.documentElement);
    lib.arenaReady.push(install); install();
    const controller = {
        setEnabled(value) { enabled = toBool(value); lib.config[key] = enabled; if (!enabled) clear(); else { refresh(); schedule(); } ui.updatehl?.(); },
        refresh: check,
        dispose() {
            disposed = true; clear(); resize.disconnect();
            document.removeEventListener('pointermove', moveDrag, true); document.removeEventListener('pointerup', endDrag, true); document.removeEventListener('pointercancel', cancelDrag, true);
            window.removeEventListener('blur', cancelDrag);
            for (const [list, fn] of [[lib.hooks.checkEnd, check], [lib.hooks.uncheckEnd, uncheck], [lib.arenaReady, install]]) { const index = list.indexOf(fn); if (index >= 0) list.splice(index, 1); }
            for (const undo of restore.reverse()) undo();
            controllers.delete(lib); ui.updatehl?.();
        },
    };
    controllers.set(lib, controller); return controller;
}
