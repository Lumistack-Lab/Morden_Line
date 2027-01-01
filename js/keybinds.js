// 键位绑定：动作表、默认值、友好键名、校验
// code 一律使用 KeyboardEvent.code / 鼠标用 Mouse0..Mouse4（与 input 记录保持一致；滚轮保留给变倍）

export const BIND_ACTIONS = [
  // 移动
  { id: 'fwd', name: '前进', group: '移动', def: 'KeyW' },
  { id: 'back', name: '后退', group: '移动', def: 'KeyS' },
  { id: 'left', name: '左移', group: '移动', def: 'KeyA' },
  { id: 'right', name: '右移', group: '移动', def: 'KeyD' },
  { id: 'sprint', name: '冲刺', group: '移动', def: 'ShiftLeft' },
  { id: 'jump', name: '跳跃', group: '移动', def: 'Space' },
  { id: 'crouch', name: '蹲伏 / 滑铲', group: '移动', def: 'CapsLock' },
  { id: 'prone', name: '趴下 / 起身', group: '移动', def: 'KeyZ' },
  // 战斗
  { id: 'fire', name: '射击', group: '战斗', def: 'Mouse0' },
  { id: 'ads', name: '瞄准', group: '战斗', def: 'Mouse2' },
  { id: 'reload', name: '换弹', group: '战斗', def: 'KeyR' },
  { id: 'changeOptic', name: '切换副镜', group: '战斗', def: 'KeyB' },
  { id: 'device', name: '操作专属套件', group: '战斗', def: 'KeyT' },
  { id: 'light', name: '切换枪灯', group: '战斗', def: 'KeyL' },
  { id: 'melee', name: '近战 / 开镜变倍', group: '战斗', def: 'KeyV' },
  { id: 'leanLeft', name: '左侧头', group: '移动', def: 'KeyQ' },
  { id: 'leanRight', name: '右侧头', group: '移动', def: 'KeyE' },
  { id: 'lethal', name: '致命装备', group: '战斗', def: '' },
  { id: 'tactical', name: '战术装备', group: '战斗', def: '' },
  // 武器与道具
  { id: 'slot1', name: '主武器', group: '武器与道具', def: 'Digit1' },
  { id: 'slot2', name: '副武器', group: '武器与道具', def: 'Digit2' },
  { id: 'swap', name: '切换武器', group: '武器与道具', def: '' },
  { id: 'blade', name: '装备近战刀', group: '武器与道具', def: 'Digit3' },
  { id: 'throwSlot', name: '切换投掷物', group: '武器与道具', def: 'Digit4' },
  { id: 'support', name: '战略轮盘', group: '武器与道具', def: 'KeyG' },
  { id: 'streak1', name: '战略快捷 1', group: '武器与道具', def: 'Digit6' },
  { id: 'streak2', name: '战略快捷 2', group: '武器与道具', def: 'Digit7' },
  { id: 'streak3', name: '战略快捷 3', group: '武器与道具', def: 'Digit5' },
  // 界面
  { id: 'interact', name: '互动 / 拾取', group: '界面', def: 'KeyF' },
  { id: 'ping', name: '标记地点', group: '界面', def: 'Mouse1' },
  { id: 'commands', name: '演练指令（本地）', group:'界面',def:'Slash' },
  { id: 'map', name: '战术地图', group: '界面', def: 'KeyM' },
  { id: 'view', name: '切换第一 / 第三人称', group: '界面', def: 'KeyP' },
  { id: 'nvg', name: '夜视仪（战役 / 霓虹都市）', group: '界面', def: 'KeyN' },
  { id: 'scoreboard', name: '记分板', group: '界面', def: 'Tab' },
  { id: 'changeClass', name: '阵亡后更换装备', group: '界面', def: 'KeyC' },
];

export const BIND_GROUPS = ['移动', '战斗', '武器与道具', '界面'];

export const DEFAULT_BINDS = Object.fromEntries(BIND_ACTIONS.map(a => [a.id, a.def]));

// 固定保留的副键（不进界面，避免一个动作开多行；可与其他动作共享）
export const BIND_EXTRA = { sprint: ['ShiftRight'], melee: ['Mouse3'] };

const SPECIAL = {
  Space: '空格', CapsLock: 'Caps Lock', Tab: 'Tab', Enter: '回车', Backspace: '退格', Escape: 'Esc',
  ShiftLeft: '左 Shift', ShiftRight: '右 Shift', ControlLeft: '左 Ctrl', ControlRight: '右 Ctrl',
  AltLeft: '左 Alt', AltRight: '右 Alt', MetaLeft: '左 Win', MetaRight: '右 Win', ContextMenu: '菜单键',
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Insert: 'Insert', Delete: 'Delete', Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
  PrintScreen: 'PrintScreen', ScrollLock: 'ScrollLock', Pause: 'Pause', NumLock: 'Num Lock',
  Mouse0: '鼠标左键', Mouse1: '鼠标中键', Mouse2: '鼠标右键', Mouse3: '鼠标侧键 1', Mouse4: '鼠标侧键 2',
  Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\',
  BracketLeft: '[', BracketRight: ']', Minus: '-', Equal: '=', Backquote: '`',
  NumpadAdd: '小键盘 +', NumpadSubtract: '小键盘 -', NumpadMultiply: '小键盘 *', NumpadDivide: '小键盘 /',
  NumpadDecimal: '小键盘 .', NumpadEnter: '小键盘回车',
};

// 键码 → 展示名
export function keyName(code) {
  if (!code) return '未绑定';
  if (SPECIAL[code]) return SPECIAL[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return '小键盘 ' + code.slice(6);
  if (/^F\d{1,2}$/.test(code)) return code;
  return code;
}

// 动作当前展示名（未绑定时用动作自带的说明）
export function bindLabel(actionId, binds) {
  const code = binds && binds[actionId];
  if (code) return keyName(code);
  const a = BIND_ACTIONS.find(x => x.id === actionId);
  return a && a.note ? a.note : '未绑定';
}

// 合并并校验：缺失动作补默认值，非法值丢弃，空串（主动解绑）保留
export function sanitizeBinds(raw) {
  const out = { ...DEFAULT_BINDS };
  if (raw && typeof raw === 'object') {
    for (const a of BIND_ACTIONS) {
      const v = raw[a.id];
      if (typeof v === 'string' && v.length <= 32) out[a.id] = v;
    }
  }
  if (raw && typeof raw==='object' && !('support' in raw)) {
    if (out.lethal === 'KeyG' && !Object.values(raw).includes('KeyE')) out.lethal='KeyE';
    if (out.streak1 === 'Digit3' && !Object.values(raw).includes('Digit6')) out.streak1='Digit6';
    for (const id of ['support','throwSlot','prone']) if (!(id in raw) && Object.entries(out).some(([k,v]) => k !== id && v === out[id])) out[id] = '';
  }
  if(raw && typeof raw==='object' && !('blade' in raw)) {
    if(out.throwSlot==='Digit3')out.throwSlot='Digit4';
    if(Object.entries(out).some(([k,v])=>k!=='blade'&&v==='Digit3'))out.blade='';
  }
  for(const action of ['changeOptic','light','device','view'])if(raw && typeof raw==='object' && !(action in raw) && Object.values(raw).includes(out[action]))out[action]='';
  if(raw && typeof raw==='object' && !('commands' in raw) && Object.values(raw).includes('Slash'))out.commands='';
  if(raw && typeof raw==='object' && !('leanLeft' in raw || 'leanRight' in raw)){
    if(out.lethal==='KeyE')out.lethal='';
    if(out.tactical==='KeyQ')out.tactical='';
    const free=(id,code)=>!Object.entries(out).some(([k,v])=>k!==id&&v===code);
    if(out.streak2==='Digit4')out.streak2='Digit7';
    if(raw.throwSlot==='Digit7' && free('throwSlot','Digit4'))out.throwSlot='Digit4';
    for(const id of ['leanLeft','leanRight','throwSlot','streak2']){
      if(out[id]===DEFAULT_BINDS[id]&&!free(id,out[id]))out[id]='';
    }
  }
  return out;
}
