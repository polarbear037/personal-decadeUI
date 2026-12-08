/**
 * @fileoverview OL风格技能插件
 * @description 合并区域布局、技能排序（主动技优先）、转换技阴阳图标、额外技能黄点
 */
import { lib, game, ui, get, ai, _status } from "noname";
import { createBaseSkillPlugin } from "./base.js";
import { getAvailableSkills, updateSkillUsability, isGSkillCacheSame, shouldSkipEquipSkill } from "./gskillMixin.js";
import { skillButtonTooltip } from "../../../src/ui/skillButtonTooltip.js";
import { syncOnlineJudgeLayout } from "../../../src/ui/online-judge-layout.js";

const ASSETS_PATH = "extension/十周年UI/ui/assets/skill/online";
let limitedEffectSequence = 0;

function getOnlineConversionState(skillId) {
	const markNode = game.me?.node?.xSkillMarks?.querySelector(`.skillMarkItem.zhuanhuanji[data-id="${skillId}"]`);
	return markNode ? (markNode.classList.contains("yin") ? "yin" : "yang") : game.me?.yingedSkills?.includes(skillId) ? "yin" : "yang";
}

let skillUsabilityContainer;
let skillUsabilityRefreshQueued = false;
const hookedSkillEvents = typeof WeakSet === "function" ? new WeakSet() : null;

function requestSkillUsabilityRefresh() {
	if (!skillUsabilityContainer || skillUsabilityRefreshQueued) return;
	skillUsabilityRefreshQueued = true;
	Promise.resolve().then(() => {
		skillUsabilityRefreshQueued = false;
		if (skillUsabilityContainer) updateSkillUsabilityEffects(skillUsabilityContainer);
	});
}

function hookSkillEventCompletion(event) {
	if (!event || typeof event.then !== "function" || !hookedSkillEvents || hookedSkillEvents.has(event)) return;
	hookedSkillEvents.add(event);
	let completion;
	try {
		completion = event.then(requestSkillUsabilityRefresh, requestSkillUsabilityRefresh);
	} catch (error) {
		return;
	}
	completion?.catch?.(requestSkillUsabilityRefresh);
}

function getSkillEventIds(event) {
	const ids = new Set();
	for (const name of [event?.skill, event?.sourceSkill, event?.button, event?._skill, event?.skillId, event?.name]) {
		if (!name || typeof name !== "string") continue;
		// 事件名只有在确实对应技能定义时才视为技能，避免把 choosePlayerCard 等普通子事件加入集合。
		if (name === event?.name && !lib?.skill?.[name]) continue;
		ids.add(name);
		try {
			const sourceSkill = get.sourceSkillFor?.(name) || get.info(name)?.sourceSkill;
			if (sourceSkill) ids.add(sourceSkill);
		} catch (error) { }
	}
	return ids;
}

function getActiveSkillIds() {
	const active = new Set();
	let current = _status?.event;
	const chain = [];
	for (let depth = 0; current && depth < 32; depth++) {
		chain.push(current);
		const parent = typeof current.getParent === "function" ? current.getParent() : current.parent;
		if (!parent || parent === current) break;
		current = parent;
	}
	// 从根事件向当前事件传播归属；远端子事件有明确 player/source 时不能继承本地父事件权限。
	let localOwner = false;
	let stopped = false;
	for (const event of chain.reverse()) {
		if (event.player != null) localOwner = event.player === game.me;
		else if (event.source != null) localOwner = event.source === game.me;
		const finished = event.finished === true || event.cancelled === true || event._cancelled === true || event._finished === true;
		if (finished) stopped = true;
		if (localOwner && !stopped) {
			const eventSkills = getSkillEventIds(event);
			for (const skill of eventSkills) active.add(skill);
			if (eventSkills.size) hookSkillEventCompletion(event);
		}
	}
	return active;
}

function getSelectedPassiveSkillIds() {
	const selected = new Set();
	if (!_status.imchoosing || _status.auto || _status.over || _status.event?.player !== game.me) return selected;
	const visited = new Set();
	for (let event = _status.event; event && visited.size < 32 && !visited.has(event); event = event.getParent?.() || event.parent) {
		visited.add(event);
		if (event.finished || event.cancelled || event._cancelled || event._finished || event.player && event.player !== game.me) break;
		// OL YEs.getState/updateInfo：只有PASSIVE_SEL播放；可发动、初次询问及自动结算均不播放。
		// 本体trigger/cost负责询问，确认后才进入以技能名命名的content事件。
		if (event.name === "trigger" || event.name?.endsWith("_cost") || /^(?:game|phase(?:Use|Draw|Discard|Judge|Zhunbei|Jieshu)?)$/.test(event.name || "")) break;
		const id = lib.skill[event.name] ? event.name : event.name === "useSkill" ? event.skill : null;
		if (!id || !lib.skill[id]) continue;
		const source = get.sourceSkillFor?.(id) || get.info(id)?.sourceSkill || id;
		if (!lib.skill[source]?.enable) {
			selected.add(id); selected.add(source);
			hookSkillEventCompletion(event);
		}
		break;
	}
	return selected;
}

function updateSkillUsabilityEffects(container) {
	if (!container) return;
	skillUsabilityContainer = container;
	const activeSkillIds = getActiveSkillIds();
	const selectedPassiveIds = getSelectedPassiveSkillIds();
	const enabled = lib.config.extension_十周年UI_newDecadeStyle === "onlineUI" && !_status.over;
	for (const node of Array.from(container.children || [])) {
		const type = node.classList.contains("enable-skill") ? "active" : node.classList.contains("trigger-skill") ? "passive" : null;
		const skillActive = enabled && !!type && (type === "passive" ? selectedPassiveIds : activeSkillIds).has(node.dataset.id);
		const usable = enabled && !!type && (type === "passive" ? skillActive : node.classList.contains("usable") || skillActive);
		const effect = usable ? type : "";
		if (node.dataset.skillButtonEffect !== effect) node.dataset.skillButtonEffect = effect;
		const activeSkillResolving = type === "active" && skillActive;
		node.classList.toggle("skill-actively-resolving", activeSkillResolving);
		node.classList.toggle("skill-passively-resolving", type === "passive" && skillActive);
		node.classList.toggle("has-skill-usability-fx", usable);
	}
}

function ensureSkillLabelContent(node) {
	if (!node || node.querySelector(":scope > .skill-label-content")) return;
	const label = document.createElement("span");
	label.className = "skill-label-content";
	for (const child of Array.from(node.childNodes)) {
		if (child.nodeType === Node.TEXT_NODE) label.appendChild(child);
	}
	if (label.childNodes.length) node.appendChild(label);
}

export function createOnlineSkillPlugin(lib, game, ui, get, ai, _status, app) {
	const base = createBaseSkillPlugin(lib, game, ui, get, ai, _status, app);

	// 新增：技能栏回弹效果类
	class BounceHandler {
		constructor(container) {
			this.container = container;
			this.offsetY = 0;
			this.enabled = true;
			this.abortController = new AbortController();
			this.activeTouchId = null;
			this._autoBounceTimer = null; // 超时回弹
			this._startY = 0;
			this.bindEvents();
		}

		bindEvents() {
			const { container, abortController } = this;
			const signal = abortController.signal;

			// 触摸开始
			container.addEventListener(
				"touchstart",
				e => {
					if (this.activeTouchId !== null) return;
					if (e.touches.length === 0) return;

					const touch = e.touches[0];
					this.activeTouchId = touch.identifier;
					this._startY = touch.clientY;
					this._clearAutoBounceTimer();
					this._cancelBounceAnim();
				},
				{ signal, passive: false }
			);

			// 触摸移动
			container.addEventListener(
				"touchmove",
				e => {
					if (!this.enabled) return;
					const touch = Array.from(e.touches).find(t => t.identifier === this.activeTouchId);
					if (!touch) return;

					const deltaY = touch.clientY - this._startY;
					e.preventDefault();

					// 计算新的偏移并应用
					const absDelta = Math.abs(deltaY);
					const maxStretch = 80;
					const resistance = 0.45;
					const raw = absDelta * resistance;
					this.offsetY = (raw / (1 + raw / maxStretch)) * (deltaY > 0 ? 1 : -1);
					container.style.transition = "none";
					container.style.transform = `translateY(${this.offsetY}px)`;

					// 重置超时自动回弹
					this._clearAutoBounceTimer();
					if (this.offsetY !== 0) {
						this._autoBounceTimer = setTimeout(() => {
							this._tryBounceBack();
							this.activeTouchId = null; // 超时后强制清除触摸状态
						}, 300);
					}
				},
				{ signal, passive: false }
			);

			// 触摸结束
			const endHandler = e => {
				if (e.type === "touchend") {
					const stillActive = Array.from(e.touches).some(t => t.identifier === this.activeTouchId);
					if (stillActive) return;
				}
				this._clearAutoBounceTimer();
				this._tryBounceBack();
				this.activeTouchId = null;
			};
			container.addEventListener("touchend", endHandler, { signal });
			container.addEventListener("touchcancel", endHandler, { signal });

			// 超时强制回弹
			container.addEventListener(
				"contextmenu",
				e => {
					if (this.activeTouchId !== null && this.offsetY !== 0) {
						e.preventDefault();
						this._clearAutoBounceTimer();
						this._tryBounceBack();
						this.activeTouchId = null;
					}
				},
				{ signal }
			);

			// 滚轮支持
			let wheelAcc = 0,
				wheelTimer = null;
			container.addEventListener(
				"wheel",
				e => {
					if (!this.enabled) return;
					e.preventDefault();
					wheelAcc += -e.deltaY;
					wheelAcc = Math.max(-60, Math.min(60, wheelAcc));
					const abs = Math.abs(wheelAcc);
					const maxStretch = 50;
					const resistance = 0.5;
					const raw = abs * resistance;
					const o = (raw / (1 + raw / maxStretch)) * (wheelAcc > 0 ? 1 : -1);
					container.style.transition = "none";
					container.style.transform = `translateY(${o}px)`;
					this.offsetY = o;
					clearTimeout(wheelTimer);
					wheelTimer = setTimeout(() => {
						this._tryBounceBack();
						wheelAcc = 0;
					}, 200);
				},
				{ signal, passive: false }
			);
		}

		_tryBounceBack() {
			if (this.offsetY !== 0) {
				this.bounceBack();
			}
		}

		_cancelBounceAnim() {
			this.container.style.transition = "none";
			this.container.style.transform = "translateY(0px)";
			this.offsetY = 0;
		}

		bounceBack() {
			const { container } = this;
			container.style.transition = "transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1)";
			container.style.transform = "translateY(0px)";
			this.offsetY = 0;
			const handler = () => {
				container.style.transition = "";
				container.removeEventListener("transitionend", handler);
			};
			container.addEventListener("transitionend", handler);
		}

		_clearAutoBounceTimer() {
			if (this._autoBounceTimer) {
				clearTimeout(this._autoBounceTimer);
				this._autoBounceTimer = null;
			}
		}

		setEnabled(val) {
			this.enabled = val;
			if (!val) {
				this._clearAutoBounceTimer();
				this._cancelBounceAnim();
			}
		}

		destroy() {
			this.abortController.abort();
			this._clearAutoBounceTimer();
			this._cancelBounceAnim();
		}
	}
	// 结束新增

	const plugin = {
		...base,

		precontent() {
			this.initTimer();
			this._extendUICreate();
			this._extendUI();
			base.initBaseRewrites.call(this);
			game.videoContent.updateSkillControl = (player, clear) => ui.updateSkillControl(player, clear);
			ui.skillControlArea = ui.create.div();
		},

		recontent() {
			base.initRecontentRewrites.call(this);
			// 覆写dialog相关
			app.reWriteFunction(ui.create, {
				dialog: [
					null,
					function (dialog) {
						dialog.classList.add("xdialog");
						app.reWriteFunction(dialog, {
							hide: [
								null,
								function () {
									app.emit("dialog:change", dialog);
								},
							],
						});
					},
				],
			});
			app.reWriteFunction(lib.element.dialog, {
				open: [
					null,
					function () {
						app.emit("dialog:change", this);
					},
				],
				close: [
					null,
					function () {
						app.emit("dialog:change", this);
					},
				],
			});
			app.reWriteFunction(lib.element.player, {
				markSkill: [
					function (args, name) {
						const info = lib.skill[name];
						if (!info) return;
						if (info.limited) return this;
						if (info.intro?.content === "limited") return this;
					},
				],
			});
			app.reWriteFunction(lib.configMenu.appearence.config, {
				update: [
					null,
					function (res, config, map) {
						map.button_press.hide();
					},
				],
			});
			app.on("playerUpdateE", player => plugin.updateMark(player));
			lib.announce.subscribe("Noname.Game.Event.Changed", requestSkillUsabilityRefresh);
			lib.hooks.checkEnd.add(requestSkillUsabilityRefresh);
			lib.hooks.uncheckEnd.add(requestSkillUsabilityRefresh);
			lib.onover.push(requestSkillUsabilityRefresh);
		},

		initTimer() {
			if (plugin.refreshTimer) clearInterval(plugin.refreshTimer);
			plugin.refreshTimer = setInterval(() => plugin.refreshSkillControls(), 1000);
		},

		refreshSkillControls() {
			if (!game.me) return;
			ui.updateSkillControl(game.me, true);
		},

		_extendUICreate() {
			Object.assign(ui.create, {
				skills: skills => {
					ui.skills = plugin.createSkills(skills, ui.skills);
					ui.skillControl?.update();
					return ui.skills;
				},
				skills2: skills => {
					ui.skills2 = plugin.createSkills(skills, ui.skills2);
					ui.skillControl?.update();
					return ui.skills2;
				},
				skills3: skills => {
					ui.skills3 = plugin.createSkills(skills, ui.skills3);
					ui.skillControl?.update();
					return ui.skills3;
				},
				skillControl: clear => {
					if (!ui.skillControl) {
						const node = ui.create.div(".skill-control", ui.arena);
						node.node = { combined: ui.create.div(".combined", node) };
						node._cachedGSkills = [];
						// 新增：初始化回弹处理器引用
						node._bounceHandler = null;
						// 结束新增
						Object.assign(node, plugin.controlElement);
						ui.skillControl = node;
					}
					if (clear) ui.skillControl.node.combined.innerHTML = "";
					return ui.skillControl;
				},
			});
		},

		// 获取虚拟装备的技能
		_getExtraEquipSkills(player) {
			const skills = [];
			if (!player?.extraEquip?.length) return skills;
			for (const [sourceSkill, equipName] of player.extraEquip) {
				const info = lib.skill[sourceSkill];
				if (info?.group) {
					const groups = Array.isArray(info.group) ? info.group : [info.group];
					groups.forEach(g => {
						if (lib.skill[g]?.equipSkill) skills.push(g);
					});
				}
				if (equipName && lib.card[equipName]?.skills) {
					skills.push(...lib.card[equipName].skills);
				}
			}
			return skills;
		},

		_extendUI() {
			ui.updateSkillControl = (player, clear) => {
				const playerSkills = player.getSkills("invisible", null, false);
				if (player === game.me) {
					const eSkills = player.getSkills("e", true, false).slice(0);
					eSkills.addArray(plugin._getExtraEquipSkills(player));
					let skills = playerSkills;
					let gSkills = ui.skills2?.skills.length ? ui.skills2.skills.filter(skill => skill !== "_recasting") : null;

					skills = skills.filter(skill => {
						const info = get.info(skill);
						return !info?.nopop || info.enable || skill.startsWith("olhedao_tianshu_");
					});

					const iSkills = player.invisibleSkills.slice(0);
					game.expandSkills(iSkills);
					skills.addArray(iSkills.filter(s => get.info(s)?.enable));

					// 过滤掉通过global关联的技能，避免重复
					if (gSkills) {
						const globalSkills = new Set();
						skills.forEach(s => {
							const info = get.info(s);
							if (info?.global) {
								const globals = Array.isArray(info.global) ? info.global : [info.global];
								globals.forEach(g => globalSkills.add(g));
							}
						});
						gSkills = gSkills.filter(s => !globalSkills.has(s));
					}

					const control = ui.create.skillControl();
					if (gSkills?.length) control.setGSkills(gSkills);
					const buttons = new Map();
					control.add(skills, eSkills, buttons);
					control.addCachedGSkills(eSkills, buttons);
					control.renderButtons(buttons, clear);
					control.update();
					game.addVideo("updateSkillControl", player, clear);
				}

				const xiandingji = {};
				const juexingji = {};
				playerSkills.forEach(skill => {
					const info = get.info(skill);
					if (!info) return;
					if (get.is.zhuanhuanji(skill, player) || info.limited || info.intro?.content === "limited") {
						xiandingji[skill] = player.awakenedSkills.includes(skill);
					}
					if ((info.juexingji || info.dutySkill) && player.awakenedSkills.includes(skill)) {
						juexingji[skill] = true;
					}
				});
				plugin.updateSkillMarks(player, xiandingji, juexingji);
			};
		},

		// 获取角色原生技能集合
		getNativeSkillSet() {
			const nativeSkillSet = new Set();
			if (!game.me) return nativeSkillSet;
			let nativeSkillsRaw = [];
			const info1 = game.me.name && lib.character[game.me.name];
			const info2 = game.me.name2 && lib.character[game.me.name2];
			if (info1?.[3]) nativeSkillsRaw = nativeSkillsRaw.concat(info1[3]);
			if (info2?.[3]) nativeSkillsRaw = nativeSkillsRaw.concat(info2[3]);
			if (nativeSkillsRaw.length === 0 && get.mode() === "guozhan") {
				try {
					const tmp = game.me.getSkills("invisible", null, false) || [];
					nativeSkillsRaw = nativeSkillsRaw.concat(tmp);
				} catch (e) { }
			}
			nativeSkillsRaw.forEach(s => {
				const expanded = game.expandSkills([s]) || [];
				expanded.forEach(es => nativeSkillSet.add(es));
				nativeSkillSet.add(s);
			});
			return nativeSkillSet;
		},

		controlElement: {
			// 设置gskill缓存
			setGSkills(skills, eSkills) {
				if (!skills?.length) return this;
				if (isGSkillCacheSame(this._cachedGSkills, skills)) return this;
				this._cachedGSkills = skills.slice();
				return this;
			},

			// 添加缓存的gskill到DOM
			addCachedGSkills(eSkills, buttons) {
				const planned = buttons || new Map();
				for (const id of this._cachedGSkills || []) {
					if (planned.has(id) || !get.info(id)) continue;
					if (shouldSkipEquipSkill(id, eSkills, { lib, game, ui, get, ai, _status })) continue;
					planned.set(id, { active: true, global: true, name: get.translation(id) });
				}
				if (!buttons) this.renderButtons(planned);
				return this;
			},

			add(skill, eSkills, buttons) {
				const planned = buttons || new Map();
				const separateEquip = lib.config.extension_十周年UI_aloneEquip && eSkills?.length;
				const equipped = new Set(separateEquip ? game.expandSkills(eSkills.slice()) : []);
				for (const id of Array.isArray(skill) ? skill : [skill]) {
					if (separateEquip && game.expandSkills([id]).some(s => equipped.has(s))) continue;
					const info = get.info(id);
					const related = [id];
					for (const group of [info?.group, info?.global]) {
						if (group) related.push(...[].concat(group).filter(s => lib.skill[s]));
					}
					const items = related.map(s => app.get.skillInfo(s));
					const active = items.filter(item => item.type === "enable");
					for (const item of active.length ? active : items) {
						if (planned.has(item.id) || equipped.has(item.id)) continue;
						if (!active.length && (!item.info || !item.translation || eSkills?.includes(item.id))) continue;
						planned.set(item.id, { active: !!active.length, global: false, name: get.translation(item.name) });
					}
				}
				if (!buttons) this.renderButtons(planned);
				return this;
			},

			renderButtons(buttons, clear) {
				const container = this.node.combined;
				const existing = new Map(Array.from(container.children, node => [node.dataset.id, node]));
				const native = plugin.getNativeSkillSet();
				const ordered = [];
				for (const [id, item] of buttons) {
					const conversion = lib.skill[id]?.zhuanhuanji ? getOnlineConversionState(id) : "";
					const label = conversion ? item.name : item.name.slice(0, 2);
					const limited = !!lib.skill[id]?.limited;
					const extra = !native.has(id);
					let node = existing.get(id);
					existing.delete(id);
					const old = node?._onlineButton;
					if (node && (!clear || old?.player === game.me && old.label === label && old.conversion === conversion &&
						old.active === item.active && old.global === item.global && old.limited === limited && old.extra === extra)) {
						ordered.push(node);
						continue;
					}
					node?.remove();
					const cls = item.active ? (limited ? ".xiandingji.enable-skill" : ".skillitem.enable-skill") : ".skillitem.trigger-skill";
					node = ui.create.div(cls, container);
					node.dataset.id = id;
					if (item.global) node.dataset.gskill = "true";
					node.innerHTML = conversion ? `<img src="${ASSETS_PATH}/skillitem_yinyang_${conversion === "yang" ? "bg1" : "bg2"}.png" class="skill-zhuanhuanji-img">${label}` : label;
					ensureSkillLabelContent(node);
					if (limited || extra) node.style.position = "relative";
					if (limited) {
						const pass = document.createElement("img");
						pass.className = "skill-xianding-pass";
						pass.src = `${ASSETS_PATH}/skillitem_xianding_active.png`;
						node.appendChild(pass);
					}
					if (extra) {
						const dot = document.createElement("img");
						dot.className = "skill-yellow-dot";
						dot.src = `${ASSETS_PATH}/skillitem_extra_active.png`;
						node.appendChild(dot);
					}
					if (item.active) app.listen(node, plugin.clickSkill);
					skillButtonTooltip.attach(node, id, game.me);
					node._onlineButton = { player: game.me, label, conversion, active: item.active, global: item.global, limited, extra };
					ordered.push(node);
				}
				if (clear) {
					for (const stale of existing.values()) stale.remove();
					this.orderButtons(ordered);
				}
			},

			orderButtons(nodes) {
				const container = this.node.combined;
				const ordered = nodes.sort((a, b) => Number(b.classList.contains("enable-skill")) - Number(a.classList.contains("enable-skill")));
				for (let i = 0; i < ordered.length; i++) {
					const current = container.children[i];
					if (ordered[i] !== current) container.insertBefore(ordered[i], current || null);
				}
			},

			update() {
				const skills = getAvailableSkills(ui);

				// 增量 add 可能追加主动技；已排好时不移动节点，保留动图与指针状态。
				if (this.node.combined.querySelector(":scope > .trigger-skill ~ .enable-skill")) {
					this.orderButtons(Array.from(this.node.combined.children));
				}
				updateSkillUsability(this.node.combined.childNodes, skills, { lib, game, ui, get, ai, _status });
				updateSkillUsabilityEffects(this.node.combined);

				const count = this.node.combined.childNodes.length;
				const level = count > 2 ? 4 : count > 0 ? 2 : 0;
				if (ui.arena.dataset.sclevel !== String(level)) ui.arena.dataset.sclevel = level;
				syncOnlineJudgeLayout(game.me);

				// >6个技能时滚动，否则关闭滚动并启用回弹
				const enableScroll = count > 6;
				this.node.combined.classList.toggle("scroll-enabled", enableScroll);
				this.classList.toggle("scroll-enabled", enableScroll);

				// 新增：回弹仅在技能数 ≤6 时生效
				if (!enableScroll) {
					// ≤6 个技能：禁用滚动，启用全区域拖拽回弹
					if (!this._bounceHandler) {
						this._bounceHandler = new BounceHandler(this.node.combined);
					} else {
						this._bounceHandler.setEnabled(true);
					}
				} else {
					// >6 个技能：启用滚动
					if (this._bounceHandler) {
						this._bounceHandler.destroy();
						this._bounceHandler = null;
					}
				}
				// 结束新增
			},
		},

		checkSkill(skill) {
			const info = lib.skill[skill];
			if (!info) return -1;
			if (info.enable) return 1;
			return 0;
		},

		clickSkill(e) {
			if (this.classList.contains("usable")) {
				const skill = this.dataset.id;
				const item = ui.skillControlArea.querySelector(`[data-id="${skill}"]`);
				item && app.mockTouch(item);
			}
		},

		createSkills(skills, node) {
			let same = true;
			if (node) {
				if (skills?.length) {
					for (let i = 0; i < node.skills.length; i++) {
						if (node.skills[i] !== skills[i]) {
							same = false;
							break;
						}
					}
				}
				if (same) return node;
				node.close();
				node.delete();
			}
			if (!skills?.length) return;
			node = ui.create.div(".control.skillControl", ui.skillControlArea);
			Object.assign(node, lib.element.control);
			skills.forEach(skill => {
				const item = ui.create.div(node);
				item.link = skill;
				item.dataset.id = skill;
				item.addEventListener(lib.config.touchscreen ? "touchend" : "click", ui.click.control);
			});
			node.skills = skills;
			node.custom = ui.click.skill;
			return node;
		},

		updateSkillMarks(player, xiandingji, juexingji) {
			let node = player.node.xSkillMarks;
			if (!node) {
				node = player.node.xSkillMarks = ui.create.div(".skillMarks", player);
			}
			node.style.display = "";

			Array.from(node.childNodes).forEach(item => {
				if (!item.classList.contains("skillMarkItem")) return;
				if (!xiandingji.hasOwnProperty(item.dataset.id) && !juexingji[item.dataset.id]) {
					item.remove();
				}
			});

			Object.entries(xiandingji).forEach(([skill, used]) => {
				if (player.hiddenSkills.includes(skill) && player !== game.me) return;
				const info = lib.skill[skill];
				let item = node.querySelector(`[data-id="${skill}"]`);
				const justUsed = used && item && !item.classList.contains("used");
				if (!item) {
					if (info.zhuanhuanji) {
						item = ui.create.div(".skillMarkItem.zhuanhuanji", node, "");
					} else {
						item = ui.create.div(".skillMarkItem.xiandingji", node, get.translation(skill).slice(0, 2));
					}
				}
				if (player === game.me && info.limited && info.enable) {
					const button = used && !_status.over && lib.config.extension_十周年UI_newDecadeStyle === "onlineUI"
						&& ui.skillControl?.node.combined.querySelector(`.xiandingji.enable-skill[data-id="${skill}"]`);
					if (button) {
						// 技能栏定时重建，复用同一张动图，让单次动画播完并停在末帧。
						if (justUsed) {
							const effect = new Image();
							effect.className = "skill-xianding-effect";
							effect.alt = "";
							// 每次真实消耗单独计帧，避免浏览器复用上次已停在末帧的资源。
							effect.src = `${ASSETS_PATH}/fx_UI_AnNIu_XianDing_new_play_once.png?use=${++limitedEffectSequence}`;
							item._limitedButtonEffect = effect;
						}
						const effect = item._limitedButtonEffect;
						if (effect && effect.parentNode !== button) button.appendChild(effect);
					} else if (item._limitedButtonEffect) {
						item._limitedButtonEffect.remove();
						delete item._limitedButtonEffect;
					}
				}
				item.classList.toggle("used", used);
				if (info.zhuanhuanji) {
					const state = item.classList.contains("yin") || player.yingedSkills?.includes(skill) ? "yin" : "yang";
					item.classList.toggle("yin", state === "yin");
					item.classList.toggle("yang", state === "yang");
					item._decadeUIConversionState = state;
				}
				if (item.dataset.id !== skill) item.dataset.id = skill;
			});

			Array.from(node.querySelectorAll(".juexingji")).forEach(item => {
				if (!juexingji[item.dataset.id]) item.remove();
			});

			Object.keys(juexingji).forEach(skill => {
				if (player.hiddenSkills.includes(skill) && player !== game.me) return;
				if (node.querySelector(`[data-id="${skill}"]`)) return;
				const info = lib.skill[skill];
				const cls = info.dutySkill ? ".skillMarkItem.duty" : ".skillMarkItem.juexingji";
				const item = ui.create.div(cls, node, get.translation(skill).charAt(0));
				if (item.dataset.id !== skill) item.dataset.id = skill;
			});
		},

		updateMark(player) {
			const eh = player.node.equips.childNodes.length * 22;
			const bv = Math.max(88, eh) * 0.8 + 1.6;
			player.node.marks.style.bottom = `${bv}px`;
		},
	};

	return plugin;
}
