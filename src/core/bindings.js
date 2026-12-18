// Rebindable actions: [id, default key/mouse code, label]. Input maps each default code to the player's chosen code.
export const ACTIONS = [
  ['forward', 'KeyW', 'Move forward'],
  ['back', 'KeyS', 'Move backward'],
  ['left', 'KeyA', 'Move left'],
  ['right', 'KeyD', 'Move right'],
  ['sprint', 'ShiftLeft', 'Sprint'],
  ['crouch', 'ControlLeft', 'Crouch / hang inverted'],
  ['jump', 'Space', 'Jump / vault / rappel / detach'],
  ['leanL', 'KeyQ', 'Lean left'],
  ['leanR', 'KeyE', 'Lean right'],
  ['interact', 'KeyF', 'Interact / plant / defuse'],
  ['reload', 'KeyR', 'Reload'],
  ['gadget', 'KeyG', 'Unique operator gadget'],
  ['utility', 'Mouse1', 'Secondary utility (Grenade / C4)'],
  ['camera', 'KeyV', 'Camera feed'],
  ['fire', 'Mouse0', 'Fire'],
  ['aim', 'Mouse2', 'Aim down sights'],
  ['weapon1', 'Digit1', 'Primary weapon'],
  ['weapon2', 'Digit2', 'Secondary weapon']
];

export const keyName = c =>
  ({
    Mouse0: 'Left Mouse',
    Mouse1: 'Middle Mouse',
    Mouse2: 'Right Mouse',
    ShiftLeft: 'Left Shift',
    ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl',
    ControlRight: 'Right Ctrl',
    Space: 'Space',
    AltLeft: 'Left Alt'
  }[c] ||
  c
    .replace(/^Key|^Digit/, '')
    .replace(/^Arrow/, '↕ ')
    .replace('↕ Up', '↑')
    .replace('↕ Down', '↓')
    .replace('↕ Left', '←')
    .replace('↕ Right', '→'));
