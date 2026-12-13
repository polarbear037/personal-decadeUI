/**
 * @fileoverview 宝宝杀风格lbtn插件
 * 特点：简化按钮、宝宝杀风格菜单
 */
import { lib, game, ui, get, ai, _status } from "noname";
import { createBaseLbtnPlugin } from "./base.js";
import { syncBabyActionButtons } from "../../../src/ui/baby-action-buttons.js";
import { createBabyBackgroundSelector } from "./baby-backgrounds.js";

function createCounterText(host) {
	const span = document.createElement("span");
	const text = document.createTextNode("");
	span.appendChild(text);
	host.appendChild(span);
	return text;
}

export function createBabyLbtnPlugin(lib, game, ui, get, ai, _status, app) {
	const base = createBaseLbtnPlugin(lib, game, ui, get, ai, _status, app);
	const assetPath = "extension/十周年UI/ui/assets/lbtn/";
	const hudAssets = `${lib.assetURL}extension/十周年UI/image/ui/baby/`;
	const backgrounds = createBabyBackgroundSelector(lib, game, ui, get, _status);

	return {
		...base,
		skinName: "baby",

		content(next) {
			lib.skill._uicardupdate = {
				trigger: { player: "phaseJieshuBegin" },
				forced: true,
				unique: true,
				popup: false,
				silent: true,
				noLose: true,
				noGain: true,
				noDeprive: true,
				priority: -Infinity,
				filter: (event, player) => player === game.me,
				content() {
					ui.updateSkillControl?.(game.me, true);
				},
			};
		},

		precontent() {
			base.initBaseRewrites.call(this);
			this.initArenaReady();
			// 本风格由整理上方的选牌按钮接管本体全选入口。
			ui.create.cardChooseAll = () => null;
		},

		initArenaReady() {
			const self = this;
			lib.arenaReady.push(() => {
				backgrounds.restore();
				if (_status.connectMode) lib.hooks.gameStart.add(backgrounds.restore);
				self.initRoundUpdate();
				self.initPlayerNicknames();
				self.createTableTools();
				self.createTopLeftMenu();
			});
		},

		// 初始化玩家昵称
		initPlayerNicknames() {
			clearInterval(this.nicknameTimer);
			const nicknames = ["缘之空", "小小恐龙", "自然萌", "海边的ebao", "小云云", "点点", "猫猫虫", "小爱莉", "冰佬", "鹿鹿", "黎佬", "浮牢师", "U佬", "蓝宝", "影宝", "柳下跖", "无语", "小曦", "墨渊", "k9", "扶苏", "皇叔"];

			this.nicknameTimer = setInterval(() => {
				game.countPlayer(player => {
					if (!player.nickname) {
						player.nickname = player === game.me ? lib.config.connect_nickname : nicknames.randomGet();
					}
				});
			}, 1000);
		},

		createTableTools() {
			const tools = ui.create.div(".baby-table-tools", ui.arena);
			const all = ui.create.div(".baby-select-all-button", "全选", tools, toggleSelection);
			all.setAttribute("role", "button");
			all.hidden = true;
			ui.create.div(".baby-sort-button", "整理", tools, () => this.sortHandCards());
			ui.create.div(".meiguiButton_new", tools).setAttribute("aria-label", "互动");
			ui.create.div(".jiluButton_new", tools, ui.click.pause).setAttribute("aria-label", "交流");

			let owner;
			function hide() {
				owner = null;
				all.hidden = true;
				all.setAttribute("aria-pressed", "false");
			}

			function sync(event) {
				if (event !== _status.event || !event?.isMine?.() || event.finished || _status.auto || _status.video || _status.over ||
					!lib.config.choose_all_button || ui.arena.classList.contains("choose-character") || !event.filterCard ||
					event.custom?.replace?.card || !(get.select(event.selectCard)[1] > 0)) return hide();
				const available = get.selectableCards().length;
				const selected = ui.selected.cards.length;
				if (!selected && !available) return hide();
				// 本体在同一事件中先选牌再选目标。保留纯选牌时的撤销入口。
				if (selected && !available && event.filterTarget && get.select(event.selectTarget)[1] > 0) return hide();
				const filled = selected > 0 && !available;
				owner = event;
				all.hidden = false;
				all.setAttribute("aria-pressed", String(filled));
			}

			function toggleSelection(click) {
				click?.stopPropagation();
				const event = _status.event;
				if (all.hidden || owner !== event) return;
				game.playAudio("../extension/十周年UI/audio/card_click.mp3");
				const clear = all.getAttribute("aria-pressed") === "true";
				const candidates = clear ? [...ui.selected.cards] : get.selectableCards();
				// 快选只改变选牌，逐张走本体过滤、数量和转化牌检查，留给玩家确认。
				const touchCheck = _status.touchnocheck, clicked = _status.clicked;
				try {
					_status.touchnocheck = true;
					for (const card of candidates) {
						if (_status.event !== event || owner !== event || event.finished || (!clear && ui.selected.cards.length >= get.select(event.selectCard)[1])) break;
						if (!card.classList.contains("selectable") || card.classList.contains("selected") !== clear) continue;
						_status.clicked = false;
						ui.click.card.call(card);
						card._syncSelection?.();
					}
				} finally {
					_status.touchnocheck = touchCheck;
					_status.clicked = clicked;
				}
				if (_status.event === event && owner === event && !event.finished) sync(event);
			}
			lib.hooks.checkEnd.add(sync);
			lib.hooks.uncheckEnd.add((event, types) => { if (types.includes("card")) hide(); });
			lib.announce.subscribe("Noname.Game.Event.Changed", hide);
			lib.onover.push(hide);
		},

		createTopLeftMenu() {
			const menuBtn = ui.create.node("img");
			menuBtn.classList.add("baby-game-menu-button");
			menuBtn.alt = "菜单";
			menuBtn.tabIndex = 0;
			menuBtn.src = `${hudAssets}menuBtn.png`;
			ui.window.appendChild(menuBtn);

			let menuPopup = null;

			const openMenu = () => {
				if (menuPopup) return;
				game.playAudio(`../${assetPath}CD/click.mp3`);

				menuPopup = ui.create.div(".popup-container", { background: "rgb(0,0,0,0)" }, ui.window);
				menuPopup.addEventListener("click", e => {
					game.playAudio(`../${assetPath}CD/back.mp3`);
					e.stopPropagation();
					closeMenu();
				});

				const toolbar = ui.create.div(".baby-menu-tools", menuPopup);

				// 设置
				const szBtn = ui.create.div(".SZ", toolbar);
				szBtn.addEventListener("click", () => {
					game.playAudio(`../${assetPath}CD/button.mp3`);
					ui.click.configMenu?.();
					ui.system1.classList.remove("shown");
					ui.system2.classList.remove("shown");
					closeMenu();
				});

				// 离开
				const lkBtn = ui.create.div(".LK", toolbar);
				lkBtn.addEventListener("click", () => {
					game.playAudio(`../${assetPath}CD/button.mp3`);
					window.location.reload();
				});

				// “反馈”贴图是欢杀桌面切换的入口。
				const bjBtn = ui.create.div(".BJ", toolbar);
				bjBtn.setAttribute("aria-label", "切换桌面");
				bjBtn.addEventListener("click", event => {
					event.stopPropagation();
					game.playAudio(`../${assetPath}CD/button.mp3`);
					closeMenu();
					backgrounds.open(menuBtn);
				});

				// 投降
				const txBtn = ui.create.div(".TX", toolbar);
				txBtn.addEventListener("click", () => {
					game.playAudio(`../${assetPath}CD/button.mp3`);
					game.over();
				});

				// 托管
				const tgBtn = ui.create.div(".TG.tuoguanButton", toolbar);
				toolbar.append(tgBtn, txBtn, bjBtn, lkBtn);
				tgBtn.addEventListener("click", () => {
					game.playAudio(`../${assetPath}CD/button.mp3`);
					ui.click.auto();
				});
			};

			const closeMenu = () => {
				if (menuPopup) {
					menuPopup.delete(200);
					menuPopup = null;
				}
			};

			menuBtn.onclick = () => (menuPopup ? closeMenu() : openMenu());
			menuBtn.onkeydown = event => {
				if (event.key !== "Enter" && event.key !== " ") return;
				event.preventDefault();
				menuBtn.click();
			};
		},

		create: {
			control() {},

			confirm() {
				const confirm = base.create.confirm();
				const update = confirm.update;
				confirm.update = function (...args) {
					const result = update.apply(this, args);
					syncBabyActionButtons(this);
					return result;
				};
				syncBabyActionButtons(confirm);
				return confirm;
			},

			handcardNumber() {
				clearInterval(ui.handcardNumber?.node.cardNumber.interval);
				const isRight = lib.config["extension_十周年UI_rightLayout"] === "on";

				// 手牌数量
				const className = isRight ? ".handcardNumber" : ".handcardNumber1";
				const node = ui.create.div(className, ui.arena).hide();
				node.node = {
					cardPicture: ui.create.div(".cardPicture", node),
					cardNumber: ui.create.div(".cardNumber", node),
				};
				const number = node.node.cardNumber;
				number.innerHTML = '<span><font></font><sp style="font-size:15px;font-family:yuanli;color:#FFFCF5;">/</sp></span>';
				const currentFont = number.querySelector("font");
				const currentText = currentFont.appendChild(document.createTextNode(""));
				const limitText = document.createTextNode("");
				number.firstChild.appendChild(limitText);

				node.updateCardnumber = function () {
					if (!game.me) return;
					const current = game.me.countCards("h") || 0;
					const limit = game.me.getHandcardLimit() || 0;
					const color = current > limit ? "red" : "white";
					const displayLimit = limit === Infinity ? "∞" : limit;

					if (currentText.data !== String(current)) currentText.data = current;
					if (currentFont.getAttribute("color") !== color) currentFont.setAttribute("color", color);
					if (limitText.data !== String(displayLimit)) limitText.data = displayLimit;
					this.show();
					game.addVideo("updateCardnumber", null, { cardNumber: limit });
				};

				node.node.cardNumber.interval = setInterval(() => ui.handcardNumber?.updateCardnumber(), 1000);
				game.addVideo("createhandcardNumber");
				return node;
			},

			cardRoundTime() {
				clearInterval(ui.time4?.interval);
				clearTimeout(ui.cardRoundTime?.node.cardPileNumber.interval);
				const node = ui.create.div(".cardRoundNumber", ui.window, ui.click.pause).hide();
				node.node = {
					cardPileNumber: ui.create.div(".cardPileNumber", node),
					roundNumber: ui.create.div(".roundNumber", node),
					time: ui.create.div(".time", node),
					record: ui.create.div(".baby-record-label", "记录", node),
				};
				const roundText = createCounterText(node.node.roundNumber);
				const pileText = createCounterText(node.node.cardPileNumber);
				const timeText = createCounterText(node.node.time);

				node.updateRoundCard = function () {
					const cardNum = ui.cardPile.childNodes.length || 0;
					const round = Math.max(1, game.roundNumber || 1);
					if (roundText.data !== `${round}轮`) roundText.data = `${round}轮`;
					this.setNumberAnimation(cardNum);
					this.show();
					game.addVideo("updateCardRoundTime", null, { cardNumber: cardNum, roundNumber: round });
				};

				node.setNumberAnimation = function (num, step) {
					const item = this.node.cardPileNumber;
					clearTimeout(item.interval);

					if (!item._num) {
						if (pileText.data !== String(num)) pileText.data = num;
						item._num = num;
					} else if (item._num !== num) {
						if (!step) step = 500 / Math.abs(item._num - num);
						item._num += item._num > num ? -1 : 1;
						pileText.data = item._num;
						if (item._num !== num) {
							item.interval = setTimeout(() => this.setNumberAnimation(num, step), step);
						}
					}
				};

				// 计时器
				ui.time4 = node.node.time;
				ui.time4.starttime = get.utc();
				ui.time4.interval = setInterval(() => {
					const num = Math.round((get.utc() - ui.time4.starttime) / 1000);
					const pad = n => (n < 10 ? `0${n}` : n);
					if (num >= 3600) {
						const h = Math.floor(num / 3600);
						const m = Math.floor((num - h * 3600) / 60);
						const s = num - h * 3600 - m * 60;
						timeText.data = `${pad(h)}:${pad(m)}:${pad(s)}`;
					} else {
						const m = Math.floor(num / 60);
						const s = num - m * 60;
						timeText.data = `${pad(m)}:${pad(s)}`;
					}
				}, 1000);

				game.addVideo("createCardRoundTime");
				return node;
			},
		},
	};
}
