const BOOKMARK = 'collapse.reading.v2';
const BOOK_KEYS = [BOOKMARK, 'vortex_history', 'vortex_observed', 'vortex_confirmed'];

class QuantumNarrativeEngine {
    constructor(data) {
        this.data = data;
        this.storyViewport = document.getElementById('narrative-content');
        this.actionButtons = document.getElementById('action-buttons');
        this.stateIndicator = document.getElementById('quantum-state');
        this.count = document.getElementById('coherence');
        this.mapBtn = document.getElementById('view-map-btn');
        this.map = document.getElementById('map-overlay');
        this.modal = document.getElementById('quantum-modal');
        this.history = this.restore();
        this.init();
    }

    restore() {
        for (const key of [BOOKMARK, 'vortex_history']) {
            try {
                const entries = JSON.parse(localStorage.getItem(key));
                if (!Array.isArray(entries)) continue;
                return entries.map(item => typeof item === 'string' ? { id: item } : item)
                    .filter(item => typeof item?.id === 'string' && item.id !== 'start' &&
                        Object.hasOwn(this.data, item.id));
            } catch { /* Older or unreadable data should not prevent reading. */ }
        }
        return [];
    }

    save() {
        try {
            localStorage.setItem(BOOKMARK, JSON.stringify(this.history));
        } catch {
            this.count.textContent = '저장 불가';
        }
    }

    init() {
        const open = () => this.loadNode(location.hash === '#airlock' ? 'atom_100' : 'start',
            { standalone: location.hash === '#airlock' });
        open();
        window.addEventListener('hashchange', open);
        this.mapBtn.onclick = () => this.openMap();
        document.getElementById('close-map-btn').onclick = () => this.map.close();
        document.getElementById('reset-btn').onclick = () => {
            this.confirm('독서 기록 초기화', '《붕괴》의 이어읽기와 선택 기록을 모두 지울까요?', () => {
                try {
                    for (const key of BOOK_KEYS) localStorage.removeItem(key);
                } catch {
                    this.count.textContent = '초기화 실패';
                    return;
                }
                this.history = [];
                this.loadNode('start');
            });
        };
    }

    confirm(title, message, onConfirm) {
        document.getElementById('modal-title').textContent = title;
        document.getElementById('modal-body').textContent = message;
        document.getElementById('modal-cancel').onclick = () => this.modal.close();
        document.getElementById('modal-confirm').onclick = () => {
            this.modal.close();
            onConfirm();
        };
        this.modal.showModal();
    }

    loadNode(nodeId, { standalone = false, resume = false, via = null, echo } = {}) {
        const node = this.data[nodeId];
        if (!node) return;
        if (location.hash === '#airlock' && !standalone) {
            history.replaceState(null, '', location.pathname + location.search);
        }
        clearTimeout(this.timer);
        this.mapBtn.disabled = false;
        this.storyViewport.classList.remove('collapse-effect');
        document.getElementById('app-container').style.animation = '';
        this.currentState = node;
        if (!standalone && nodeId !== 'start' && !resume) {
            // Capture the branch at the time of this visit so a later reread cannot change it.
            const inherited = via && echo === undefined ? this.history.at(-1)?.echo : null;
            const chosen = Object.hasOwn(this.data.atom_252?.echoes || {}, nodeId) ? nodeId : echo || inherited;
            this.history.push({ id: nodeId, via, echo: chosen || null });
        }
        this.stateIndicator.textContent = standalone ? '단편' : node.superpositions ? '중첩' : '관측';
        this.count.textContent = '기록 ' + this.history.length;
        if (node.airlock) {
            const scene = resume && this.history.at(-1)?.scene;
            this.renderAirlock(node, Object.hasOwn(node.airlock, scene) ? scene : '도착', standalone);
        } else {
            const lastEcho = this.history.at(-1)?.echo;
            const coda = node.echoes && Object.hasOwn(node.echoes, lastEcho) && node.echoes[lastEcho];
            this.renderNode(coda ? { ...node, content: node.content + '\n\n' + coda } : node);
            if (!standalone && nodeId !== 'start') this.save();
        }
    }

    renderAirlock(node, scene, standalone) {
        if (!standalone) {
            this.history.at(-1).scene = scene;
            this.save();
        }
        const content = scene === '도착' ? node.content : node.airlock[scene];
        let actions;
        const home = { text: '첫 화면으로', next: 'start' };
        if (scene === '끝') {
            actions = standalone ? [home] : [...node.actions, home];
        } else {
            const stages = {
                '도착': ['에어락 안쪽 문 열기', '상자'],
                '상자': ['상자 열기', '밸브'],
                '밸브': ['밸브 들어 올리기', '명함'],
                '명함': ['밸브 끼우기', '끝']
            };
            const [text, next] = stages[scene];
            const advance = { text, onSelect: () => this.renderAirlock(node, next, standalone) };
            actions = standalone ? [advance, { text: '단편 닫기', next: 'start' }] : [advance];
        }
        this.renderNode({ id: node.id, title: node.title, content, actions });
        if (scene === '밸브') {
            const valve = document.getElementById('airlock-valve');
            this.storyViewport.querySelector('h1').after(valve.content.firstElementChild.cloneNode(true));
        }
    }

    renderNode(node) {
        const heading = document.createElement('h1');
        heading.textContent = node.title;
        heading.tabIndex = -1;
        const body = document.createElement('p');
        body.textContent = node.content;
        this.storyViewport.replaceChildren(heading, body);
        this.storyViewport.classList.remove('fade-in');
        void this.storyViewport.offsetWidth;
        this.storyViewport.classList.add('fade-in');
        this.storyViewport.parentElement.scrollTop = 0;
        document.getElementById('app-container').scrollTop = 0;
        heading.focus({ preventScroll: true });
        this.renderActions(node.id, node.actions);
    }

    renderActions(nodeId, actions) {
        this.actionButtons.replaceChildren();
        const last = this.history.at(-1);
        if (nodeId === 'start' && last) {
            const resume = document.createElement('button');
            resume.textContent = '이어 읽기 · ' + this.data[last.id].title;
            resume.className = 'quantum-pulse';
            resume.onclick = () => this.loadNode(last.id, { resume: true });
            this.actionButtons.append(resume);
        }
        for (const action of actions) {
            const btn = document.createElement('button');
            btn.textContent = action.text;
            if (!this.actionButtons.childElementCount) btn.className = 'quantum-pulse';
            btn.onclick = () => {
                if (action.onSelect) action.onSelect();
                else if (action.type === 'collapse') this.collapseSuperposition();
                else this.loadNode(action.next, {
                    standalone: nodeId === 'start' && action.next === 'atom_100',
                    via: nodeId && nodeId !== 'start' ? nodeId : null
                });
            };
            this.actionButtons.append(btn);
        }
    }

    collapseSuperposition() {
        if (!this.currentState.superpositions) return;

        const observedState = this.currentState;
        for (const button of this.actionButtons.children) button.disabled = true;
        this.storyViewport.classList.add('collapse-effect');
        document.getElementById('app-container').style.animation = 'noiseMovement 0.1s infinite';

        this.mapBtn.disabled = true;
        this.timer = setTimeout(() => {
            this.storyViewport.classList.remove('collapse-effect');
            document.getElementById('app-container').style.animation = '';

            if (this.currentState !== observedState) return;
            this.mapBtn.disabled = false;
            const randomIdx = Math.floor(Math.random() * observedState.superpositions.length);
            const selected = observedState.superpositions[randomIdx];
            const node = {
                title: this.currentState.title,
                content: this.currentState.content + "\n\n" + selected.text,
                actions: [{ text: "계속하기 (관측 완료)", next: selected.next }]
            };

            this.stateIndicator.textContent = '확정';
            this.history.push({ id: selected.next });
            this.count.textContent = '기록 ' + this.history.length;
            this.save();
            node.actions[0].onSelect = () => this.loadNode(selected.next, { resume: true });
            this.renderNode(node);
        }, matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 800);
    }

    openMap() {
        const list = document.getElementById('entanglement-map');
        const summary = document.getElementById('map-summary');
        list.replaceChildren();
        const visited = new Set(this.history.map(item => item.id));
        const paths = new Set(this.history.map(item => item.via + '/' + item.id));
        summary.textContent = visited.size
            ? '읽은 장면 ' + visited.size + '개 · 최근 순서입니다. 장면을 누르면 다시 읽을 수 있습니다.'
            : '본편을 읽으면 여기에 지나온 장면과 다른 선택이 표시됩니다.';
        const element = (tag, cls, label) => {
            const el = document.createElement(tag);
            el.className = cls;
            el.textContent = label;
            return el;
        };
        const go = (id, via, echo) => {
            this.map.close();
            this.loadNode(id, { via, echo });
        };
        this.history.slice().reverse().forEach((entry, offset) => {
            const index = this.history.length - 1 - offset;
            const node = this.data[entry.id];
            const from = Object.hasOwn(this.data, entry.via) ? this.data[entry.via] : null;
            const chosen = from?.actions?.find(action => action.next === entry.id);
            const row = element('li', 'stop', '');
            const title = element('button', 'revisit', (index + 1) + '  ·  ' + node.title);
            title.onclick = () => go(entry.id, null, entry.echo);
            const remove = element('button', 'remove-stop', '삭제');
            remove.setAttribute('aria-label', node.title + ' 방문 기록 한 건 삭제');
            remove.onclick = () => this.confirm('방문 기록 삭제', '‘' + node.title + '’ 방문 기록 한 건을 지울까요?', () => {
                this.history.splice(index, 1);
                if (this.history[index]) this.history[index].via = null;
                this.save();
                if (index === this.history.length) {
                    this.map.close();
                    this.loadNode('start');
                } else {
                    this.count.textContent = '기록 ' + this.history.length;
                    this.openMap();
                    document.getElementById('close-map-btn').focus();
                }
            });
            row.append(title, remove);
            if (chosen) {
                row.append(element('p', 'taken', from.title + ' → ' + chosen.text));
                for (const action of from.actions) {
                    if (!action.next || action.next === 'start' || paths.has(from.id + '/' + action.next)) continue;
                    const fork = element('button', 'untaken', '다른 선택 · ' + action.text);
                    fork.onclick = () => go(action.next, from.id, this.history[index - 1]?.echo || null);
                    row.append(fork);
                }
            }
            list.append(row);
        });
        if (!this.map.open) {
            this.map.showModal();
            list.scrollTop = 0;
        }
    }
}

window.addEventListener('load', () => new QuantumNarrativeEngine(STORY_DATA));
