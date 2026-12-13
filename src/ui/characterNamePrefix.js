import { get, lib } from "noname";
const t = ["新杀", "手杀", "OL", "TW"],
	n = name => {
		const prefix = t.find(t => name.startsWith(t));
		return prefix ? name.slice(prefix.length) : name;
	};
// “欢杀”在活动武将中显示为“欢”，与“界 / 神”等版本前缀独立。
// 这里只隐藏已确认的服务器/客户端来源，不按显示字或武将ID删字。
const serverPrefixes = [...t, "欢杀", "微信", "小程序", "新一将"];
function stripServerPrefixes(name) {
	let prefix;
	while ((prefix = serverPrefixes.find(prefix => name.startsWith(prefix)))) name = name.slice(prefix.length);
	return name;
}
function babySlimName(str, name) {
	const prefixes = lib.translate[`${str}_prefix`]?.split("|") || [];
	const spans = [];
	let consumed = false;
	for (const prefix of prefixes) {
		if (!prefix) continue;
		if (!name.startsWith(prefix)) name = stripServerPrefixes(name);
		if (!name.startsWith(prefix)) break; // _ab 可能已经省略前缀。
		name = name.slice(prefix.length);
		consumed = true;
		spans.push(get.prefixSpan(prefix, str));
	}
	name = stripServerPrefixes(name);
	return consumed ? `${spans.join("")}<span>${name}</span>` : name;
}
function e() {
	get.slimNameHorizontal = function (str) {
		const slimName = lib.translate[`${str}_ab`] || lib.translate[str];
		if (!slimName) return "";
		if (lib.config.extension_十周年UI_newDecadeStyle === "babysha") return babySlimName(str, slimName);
		const prefixKey = `${str}_prefix`;
		if (!lib.translate[prefixKey]) return n(slimName);
		const prefixList = lib.translate[prefixKey].split("|").filter(p => !t.includes(p)),
			setPrefix = [];
		let processedName = slimName;
		for (const n of prefixList) {
			const e = t.find(hp => processedName.startsWith(hp + n));
			if (e) (setPrefix.push(n), (processedName = processedName.slice(e.length + n.length)));
			else {
				if (!processedName.startsWith(n)) break;
				(setPrefix.push(n), (processedName = processedName.slice(n.length)));
			}
		}
		if (setPrefix.length) {
			return `${setPrefix.map(t => get.prefixSpan(t, str)).join("")}<span>${n(processedName)}</span>`;
		}
		return n(processedName);
	};
	const originalPrefixSpan = get.prefixSpan;
	get.prefixSpan = function (prefix, name) {
		if (lib.config.extension_十周年UI_newDecadeStyle === "babysha") {
			prefix = stripServerPrefixes(prefix);
			return prefix ? originalPrefixSpan.call(this, prefix, name) : "";
		}
		return t.includes(prefix) ? "" : originalPrefixSpan.call(this, prefix, name);
	};
}
export { e as setupCharacterNamePrefix };
