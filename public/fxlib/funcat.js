// Catalog of the face effects (names only; the code lives in the lazily loaded fun.js / effects.js / funny.js / beasts.js / pranks.js).
// gl: needs WebGL2 (hidden otherwise). nf: works without a face (whole-frame).
const T = (g, id, ru, en, o = {}) => ({ id, ru, en, g, ...o });
export const FACE_ITEMS = [
  T('none', 'none', 'Нет', 'None'),
  T('funny', 'surprise', 'Сюрприз', 'Surprise', { gl: 1 }), T('funny', 'chin', 'Подбородок', 'Mighty chin', { gl: 1 }), T('funny', 'heavy', 'Здоровяк', 'Big fella', { gl: 1 }), T('funny', 'skyward', 'Глаза к небу', 'Eyes up', { gl: 1 }), T('funny', 'nosey', 'Носатый', 'Big nose', { gl: 1 }), T('funny', 'specs', 'Зелёные очки', 'Green specs', { gl: 1 }), T('funny', 'saucers', 'Глаза-блюдца', 'Saucer eyes', { gl: 1 }), T('funny', 'panic', 'Паника', 'Panic', { gl: 1 }), T('funny', 'crybaby', 'Плакса', 'Crybaby', { gl: 1 }), T('funny', 'egghead', 'Умник', 'Egghead', { gl: 1 }), T('funny', 'bigmouth', 'Большой рот', 'Big mouth', { gl: 1 }), T('funny', 'buck', 'Зубастик', 'Buck teeth', { gl: 1 }), T('funny', 'lips', 'Губищи', 'Big lips', { gl: 1 }),
  T('funny', 'tongue', 'Длинный язык', 'Long tongue', { gl: 1 }), T('funny', 'fibber', 'Врунишка', 'Fibber', { gl: 1 }), T('funny', 'glass', 'Об стекло', 'Squashed on glass', { gl: 1 }), T('funny', 'oldie', 'Старичок', 'Old-timer', { gl: 1 }), T('funny', 'doll', 'Куколка', 'Dolly', { gl: 1 }), T('funny', 'whirl', 'Вихрь', 'Whirl', { gl: 1 }),
  T('beast', 'deer', 'Олень', 'Reindeer', { gl: 1 }), T('beast', 'goblin', 'Гоблин', 'Goblin', { gl: 1 }), T('beast', 'cyclops', 'Циклоп', 'Cyclops', { gl: 1 }), T('beast', 'vampire', 'Вампир', 'Vampire', { gl: 1 }), T('beast', 'piggy', 'Хрюша', 'Piggy', { gl: 1 }), T('beast', 'bulldog', 'Бульдог', 'Bulldog', { gl: 1 }), T('beast', 'fish', 'Рыбка', 'Goldfish', { gl: 1 }),
  T('trans', 'dad', 'Мультяшный папа', 'Cartoon dad', { gl: 1 }), T('trans', 'alien', 'Пришелец', 'Alien', { gl: 1 }), T('trans', 'baby', 'Малыш', 'Baby', { gl: 1 }), T('trans', 'zombie', 'Зомби', 'Zombie', { gl: 1 }), T('trans', 'statue', 'Статуя', 'Statue', { gl: 1 }),
  T('cari', 'bobble', 'Болванчик', 'Bobblehead', { gl: 1 }), T('cari', 'bugeyes', 'Глаза навыкат', 'Pop-eyed', { gl: 1 }), T('cari', 'longface', 'Лошадиное лицо', 'Long face', { gl: 1 }), T('cari', 'hamster', 'Хомяк', 'Hamster', { gl: 1 }),
  T('cari', 'jelly', 'Желе', 'Jelly face', { gl: 1 }), T('cari', 'tiny', 'Крошка-лицо', 'Tiny features', { gl: 1 }), T('cari', 'spud', 'Нос-картошка', 'Spud nose', { gl: 1 }),
  T('react', 'grin', 'Улыбка до ушей', 'Ear-to-ear grin', { gl: 1 }), T('react', 'fire', 'Огнедышащий', 'Fire breather'), T('react', 'portal', 'Рот-портал', 'Mouth portal'), T('react', 'steam', 'Пар из ушей', 'Steaming mad'),
  T('react', 'brows', 'Мохнатые брови', 'Bushy brows'), T('react', 'googly', 'Бегающие глазки', 'Googly eyes'),
  T('world', 'comic', 'Комикс-мир', 'Comic world', { gl: 1, nf: 1 }),
];
export const MASK_ITEMS = [
  T('none', 'none', 'Нет', 'None'),
  T('prop', 'moustache', 'Усищи', 'Handlebar tache'), T('prop', 'bunny', 'Заячьи уши', 'Floppy ears'), T('prop', 'crown', 'Корона', 'Crown'), T('prop', 'gent', 'Джентльмен', 'Gentleman'), T('prop', 'santa', 'Дед Мороз', 'Santa'), T('prop', 'glasses', 'Очки-лупы', 'Magnifier specs', { gl: 1 }),
];
export const FACE_GROUPS = { funny: ['Смешные', 'Funny'], beast: ['Звери и чудища', 'Creatures'], trans: ['Превращения', 'Transformations'], cari: ['Карикатуры', 'Caricatures'], react: ['Реагируют на вас', 'React to you'], world: ['Весь кадр', 'Whole frame'] };
export const MASK_GROUPS = { prop: ['Реквизит', 'Props'] };
export const ITEMS = Object.fromEntries([...FACE_ITEMS, ...MASK_ITEMS].map((i) => [i.id, i]));
