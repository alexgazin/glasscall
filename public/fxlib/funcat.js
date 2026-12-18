// Catalog of the face effects (names + picker icons only; the code lives in the lazily loaded fun.js / effects.js).
// gl: needs WebGL2 (hidden otherwise). nf: works without a face (whole-frame).
const T = (g, id, e, ru, en, o = {}) => ({ id, e, ru, en, g, ...o });
export const FACE_ITEMS = [
  T('none', 'none', '🚫', 'Нет', 'None'),
  T('trans', 'dad', '🧔', 'Мультяшный папа', 'Cartoon dad', { gl: 1 }), T('trans', 'alien', '👽', 'Пришелец', 'Alien', { gl: 1 }), T('trans', 'baby', '👶', 'Малыш', 'Baby', { gl: 1 }), T('trans', 'zombie', '🧟', 'Зомби', 'Zombie', { gl: 1 }), T('trans', 'statue', '🗿', 'Статуя', 'Statue', { gl: 1 }),
  T('cari', 'bobble', '🎈', 'Болванчик', 'Bobblehead', { gl: 1 }), T('cari', 'bugeyes', '🐸', 'Глаза навыкат', 'Pop-eyed', { gl: 1 }), T('cari', 'longface', '🐴', 'Лошадиное лицо', 'Long face', { gl: 1 }), T('cari', 'hamster', '🐹', 'Хомяк', 'Hamster', { gl: 1 }),
  T('cari', 'jelly', '🍮', 'Желе', 'Jelly face', { gl: 1 }), T('cari', 'tiny', '🔬', 'Крошка-лицо', 'Tiny features', { gl: 1 }), T('cari', 'spud', '🥔', 'Нос-картошка', 'Spud nose', { gl: 1 }),
  T('react', 'grin', '😁', 'Улыбка до ушей', 'Ear-to-ear grin', { gl: 1 }), T('react', 'fire', '🔥', 'Огнедышащий', 'Fire breather'), T('react', 'portal', '🌀', 'Рот-портал', 'Mouth portal'), T('react', 'steam', '💢', 'Пар из ушей', 'Steaming mad'),
  T('react', 'brows', '🐛', 'Мохнатые брови', 'Bushy brows'), T('react', 'googly', '👀', 'Бегающие глазки', 'Googly eyes'),
  T('world', 'comic', '💥', 'Комикс-мир', 'Comic world', { gl: 1, nf: 1 }),
];
export const MASK_ITEMS = [
  T('none', 'none', '🚫', 'Нет', 'None'),
  T('prop', 'moustache', '🥸', 'Усищи', 'Handlebar tache'), T('prop', 'bunny', '🐰', 'Заячьи уши', 'Floppy ears'), T('prop', 'crown', '👑', 'Корона', 'Crown'), T('prop', 'gent', '🎩', 'Джентльмен', 'Gentleman'), T('prop', 'santa', '🎅', 'Дед Мороз', 'Santa'), T('prop', 'glasses', '🤓', 'Очки-лупы', 'Magnifier specs', { gl: 1 }),
];
export const FACE_GROUPS = { trans: ['Превращения', 'Transformations'], cari: ['Карикатуры', 'Caricatures'], react: ['Реагируют на вас', 'React to you'], world: ['Весь кадр', 'Whole frame'] };
export const MASK_GROUPS = { prop: ['Реквизит', 'Props'] };
export const ITEMS = Object.fromEntries([...FACE_ITEMS, ...MASK_ITEMS].map((i) => [i.id, i]));
