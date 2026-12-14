// Face effects library: ~110 warps, characters, age and "paint" effects described declaratively.
// def = { o: [[at, radius(×face width), magnify]], t: [blendOp, color|'hue', alpha], s: smoothing 0..1, d: [decor...], a: animation, L: legacy effect id to run first }
export function build(K) {
  const { cv, bulge, emoji, inFace, featherPoly, skinMasks, tintSkin, smoothSkin, legacyFace, OVAL, EYE_R, EYE_L, LIPS, BROW_R, BROW_L } = K;
  const list = [], defs = {};
  const groups = { eyes: ['Глаза', 'Eyes'], nose: ['Нос', 'Nose'], mouth: ['Рот и щёки', 'Mouth & cheeks'], head: ['Голова и подбородок', 'Head & chin'], combo: ['Смешные рожи', 'Funny faces'], char: ['Персонажи', 'Characters'], age: ['Возраст', 'Age'], paint: ['Стирание и клоны', 'Erase & clone'], anim: ['Живые', 'Animated'] };
  const F = (g, id, e, ru, en, d) => { list.push({ id, e, ru, en, g }); defs[id] = d; };
  const A = [['eyes', 0.2]];
  // ---- eyes ----
  F('eyes', 'ey1', '👀', 'Крупные глаза', 'Big-ish eyes', { o: [['eyes', 0.2, 1.4]] }); F('eyes', 'ey2', '👀', 'Большие глаза', 'Big eyes+', { o: [['eyes', 0.21, 1.75]] }); F('eyes', 'ey3', '👁️', 'Огромные глаза', 'Huge eyes', { o: [['eyes', 0.22, 2.2]] }); F('eyes', 'ey4', '🥏', 'Глаза-блюдца', 'Saucer eyes', { o: [['eyes', 0.27, 2.9]] });
  F('eyes', 'ey5', '🐛', 'Выпученные глаза', 'Bug eyes', { o: [['eyes', 0.19, 3.4]] }); F('eyes', 'ey6', '🔹', 'Глазки', 'Small eyes', { o: [['eyes', 0.2, 0.7]] }); F('eyes', 'ey7', '⚫', 'Бусинки', 'Bead eyes', { o: [['eyes', 0.22, 0.5]] }); F('eyes', 'ey8', '➖', 'Щёлочки', 'Squinty eyes', { o: [['eyes', 0.24, 0.38]] });
  F('eyes', 'ey9', '🫤', 'Левый глаз больше', 'Left eye bigger', { o: [['eyeA', 0.22, 2.4], ['eyeB', 0.2, 0.8]] }); F('eyes', 'ey10', '🫤', 'Правый глаз больше', 'Right eye bigger', { o: [['eyeB', 0.22, 2.4], ['eyeA', 0.2, 0.8]] });
  F('eyes', 'ey11', '🌀', 'Бегающие глаза', 'Wobbly eyes', { o: [['eyes', 0.22, 2.3]], a: 'wobble' }); F('eyes', 'ey12', '💗', 'Пульсирующие глаза', 'Pulsing eyes', { o: [['eyes', 0.22, 2.8]], a: 'pulse' });
  // ---- nose ----
  F('nose', 'no1', '👃', 'Большой нос', 'Big nose', { o: [['nose', 0.2, 1.6]] }); F('nose', 'no2', '👃', 'Огромный нос', 'Huge nose', { o: [['nose', 0.24, 2.2]] }); F('nose', 'no3', '🐘', 'Нос-гигант', 'Giant nose', { o: [['nose', 0.3, 3]] }); F('nose', 'no4', '🔹', 'Маленький нос', 'Small nose', { o: [['nose', 0.2, 0.7]] });
  F('nose', 'no5', '🐭', 'Крошечный нос', 'Tiny nose', { o: [['nose', 0.22, 0.45]] }); F('nose', 'no6', '🐷', 'Пятачок', 'Piggy snout', { o: [['nose', 0.22, 1.8]], d: ['pignose'] }); F('nose', 'no7', '🔴', 'Красный нос', 'Red nose', { o: [['nose', 0.2, 1.4]], d: ['rednose'] }); F('nose', 'no8', '🤡', 'Клоунский нос', 'Clown nose', { o: [['nose', 0.24, 2.0]], d: ['clownnose'] });
  F('nose', 'no9', '💓', 'Пульсирующий нос', 'Pulsing nose', { o: [['nose', 0.26, 2.6]], a: 'pulse' });
  // ---- mouth ----
  F('mouth', 'mo1', '👄', 'Большой рот', 'Big mouth', { o: [['mouth', 0.3, 1.6]] }); F('mouth', 'mo2', '👄', 'Огромный рот', 'Huge mouth', { o: [['mouth', 0.34, 2.2]] }); F('mouth', 'mo3', '😮', 'Рот до ушей', 'Mouth to ears', { o: [['mouth', 0.5, 2.0]] }); F('mouth', 'mo4', '🤏', 'Маленький рот', 'Small mouth', { o: [['mouth', 0.3, 0.6]] });
  F('mouth', 'mo5', '😶', 'Крошечный рот', 'Tiny mouth', { o: [['mouth', 0.32, 0.4]] }); F('mouth', 'mo6', '🐟', 'Рыбьи губы', 'Fish lips', { o: [['lips', 0.2, 2.0]] }); F('mouth', 'mo7', '🗣️', 'Говорящий рот', 'Chatty mouth', { o: [['mouth', 0.34, 2.4]], a: 'pulse' }); F('mouth', 'mo8', '🐹', 'Хомяк', 'Hamster cheeks', { o: [['cheeks', 0.24, 1.8]] });
  F('mouth', 'mo9', '🥟', 'Булочки-щёки', 'Bun cheeks', { o: [['cheeks', 0.28, 2.4]] }); F('mouth', 'mo10', '🎈', 'Надутые щёки', 'Puffed cheeks', { o: [['cheeks', 0.26, 2.2]], a: 'pulse' });
  // ---- head ----
  F('head', 'hd1', '🎈', 'Крупная голова', 'Big head', { o: [['head', 1.0, 1.35]] }); F('head', 'hd2', '🎈', 'Большая голова', 'Bigger head', { o: [['head', 1.05, 1.6]] }); F('head', 'hd3', '🫃', 'Огромная голова', 'Huge head', { o: [['head', 1.1, 1.95]] }); F('head', 'hd4', '🌕', 'Голова-шар', 'Balloon head', { o: [['head', 1.2, 2.4]] });
  F('head', 'hd5', '🤏', 'Маленькая голова', 'Small head', { o: [['head', 1.0, 0.8]] }); F('head', 'hd6', '📍', 'Булавочная голова', 'Pinhead', { o: [['head', 1.1, 0.55]] }); F('head', 'hd7', '🧠', 'Лоб', 'Big forehead', { o: [['fore', 0.4, 1.6]] }); F('head', 'hd8', '🧠', 'Лбище', 'Giant forehead', { o: [['fore', 0.5, 2.3]] });
  F('head', 'hd9', '🥄', 'Подбородок-лопата', 'Big chin', { o: [['chin', 0.35, 1.7]] }); F('head', 'hd10', '⛏️', 'Подбородок-экскаватор', 'Giant chin', { o: [['chin', 0.4, 2.4]] }); F('head', 'hd11', '🙂', 'Нет подбородка', 'No chin', { o: [['chin', 0.35, 0.55]] }); F('head', 'hd12', '💪', 'Квадратная челюсть', 'Square jaw', { o: [['jaw', 0.26, 1.5]] });
  F('head', 'hd13', '🐘', 'Слоновьи уши', 'Elephant ears', { o: [['ears', 0.32, 2.2]] }); F('head', 'hd14', '🦇', 'Огромные уши', 'Giant ears', { o: [['ears', 0.4, 3]] });
  // ---- combos ----
  F('combo', 'cb1', '🧸', 'Мультяшка', 'Cartoon', { o: [['head', 1.0, 1.3], ['eyes', 0.22, 1.8]], s: 0.7 }); F('combo', 'cb2', '🐻', 'Чебурашка', 'Big-eared critter', { o: [['ears', 0.36, 2.6], ['eyes', 0.22, 1.7], ['head', 1.0, 1.15]], s: 0.4 }); F('combo', 'cb3', '🐟', 'Рыба', 'Fish', { o: [['lips', 0.22, 2.2], ['eyes', 0.2, 0.7]] });
  F('combo', 'cb4', '🪰', 'Муха', 'Fly', { o: [['eyes', 0.26, 3.0], ['head', 1.0, 0.85]] }); F('combo', 'cb5', '🐸', 'Лягушка', 'Frog', { o: [['eyes', 0.24, 2.4], ['mouth', 0.4, 1.9]], t: ['color', '#6fbf3b', 0.45] }); F('combo', 'cb6', '🥟', 'Пельмень', 'Dumpling', { o: [['head', 1.15, 2.0], ['eyes', 0.22, 0.7], ['nose', 0.2, 0.6]] });
  F('combo', 'cb7', '🥔', 'Картошка', 'Potato', { o: [['nose', 0.3, 2.5], ['head', 1.05, 1.3]], t: ['multiply', '#d8b98a', 0.45] }); F('combo', 'cb8', '🧠', 'Мыслитель', 'Big brain', { o: [['fore', 0.52, 2.6], ['eyes', 0.2, 0.8]] }); F('combo', 'cb9', '💪', 'Качок', 'Bodybuilder', { o: [['jaw', 0.28, 1.5], ['chin', 0.35, 1.5], ['head', 1.0, 0.95]] });
  F('combo', 'cb10', '🧝', 'Хоббит', 'Hobbit', { o: [['ears', 0.34, 2.0], ['nose', 0.24, 1.7]] }); F('combo', 'cb11', '🦉', 'Совёнок', 'Owlet', { o: [['eyes', 0.28, 2.4], ['nose', 0.22, 0.6]] }); F('combo', 'cb12', '🐶', 'Пекинес', 'Pug', { o: [['nose', 0.22, 0.5], ['eyes', 0.22, 1.7], ['head', 1.0, 1.15], ['cheeks', 0.26, 1.6]] });
  F('combo', 'cb13', '🎅', 'Дед Мороз-нос', 'Santa nose', { o: [['nose', 0.26, 2.0], ['cheeks', 0.24, 1.5]], d: ['rednose', 'cheeks'] }); F('combo', 'cb14', '🪆', 'Кукла', 'Doll', { o: [['eyes', 0.22, 1.7]], s: 1, d: ['cheeks'] }); F('combo', 'cb15', '🎌', 'Манга', 'Anime', { o: [['eyes', 0.26, 2.3], ['chin', 0.35, 0.8], ['nose', 0.2, 0.55]], s: 0.9 });
  F('combo', 'cb16', '🍼', 'Крошка', 'Tiny tot', { o: [['head', 1.0, 1.15], ['eyes', 0.22, 1.5], ['nose', 0.2, 0.7]], s: 0.8, d: ['cheeks'] }); F('combo', 'cb17', '👽', 'Инопланетный лоб', 'Alien forehead', { o: [['fore', 0.55, 2.7], ['eyes', 0.22, 1.7], ['chin', 0.35, 0.7]] }); F('combo', 'cb18', '🐕', 'Бульдог', 'Bulldog', { o: [['jaw', 0.3, 1.6], ['nose', 0.2, 0.7], ['cheeks', 0.26, 1.7]] });
  F('combo', 'cb19', '🐴', 'Лошадь', 'Horse face', { o: [['chin', 0.42, 1.7], ['nose', 0.3, 1.5], ['head', 1.0, 0.9]] }); F('combo', 'cb20', '🫠', 'Расплылся', 'Melted', { o: [['head', 1.1, 1.5], ['chin', 0.5, 1.9], ['eyes', 0.22, 1.4]] }); F('combo', 'cb21', '😳', 'Всё в центре', 'Cross-eyed', { o: [['nose', 0.4, 1.7], ['eyes', 0.2, 0.75]] });
  F('combo', 'cb22', '🐭', 'Мышонок', 'Mouse face', { o: [['nose', 0.2, 1.4], ['eyes', 0.2, 1.4], ['chin', 0.35, 0.7], ['ears', 0.3, 1.8]] }); F('combo', 'cb23', '🐷', 'Свин', 'Pig', { o: [['nose', 0.26, 2.2], ['eyes', 0.2, 0.7], ['cheeks', 0.25, 1.6]], t: ['color', '#ff9ab0', 0.55], d: ['pignose'] }); F('combo', 'cb24', '🥒', 'Огурец', 'Cucumber', { o: [['head', 1.0, 0.85], ['chin', 0.4, 1.6], ['fore', 0.4, 1.3]], t: ['color', '#4caf50', 0.45] });
  // ---- characters (skin recolour + warps + decor) ----
  const C = (id, e, ru, en, d) => F('char', id, e, ru, en, d);
  C('ch-shrek', '🟢', 'Шрек', 'Ogre', { t: ['color', '#7cc43a', 0.85], o: [['ears', 0.28, 1.6], ['nose', 0.22, 1.5], ['head', 1.0, 1.1]], s: 0.3 }); C('ch-simpson', '🟡', 'Симпсон', 'Cartoon yellow', { t: ['color', '#ffd90f', 0.9], o: [['eyes', 0.22, 1.5], ['nose', 0.22, 1.4]], s: 0.8 });
  C('ch-avatar', '🔵', 'Аватар', 'Navi blue', { t: ['color', '#2d6cdf', 0.85], o: [['eyes', 0.22, 1.5], ['nose', 0.2, 0.75]], s: 0.4 }); C('ch-smurf', '🧢', 'Смурф', 'Smurf', { t: ['color', '#4fa3ff', 0.9], o: [['head', 1.05, 1.35]], s: 0.8 }); C('ch-hulk', '💚', 'Халк', 'Green giant', { t: ['color', '#3fa34d', 0.85], o: [['jaw', 0.3, 1.5], ['chin', 0.35, 1.3]], d: ['browsdark'] });
  C('ch-devil', '😈', 'Дьявол', 'Devil', { t: ['color', '#e0211b', 0.85], d: ['horns'] }); C('ch-oompa', '🟠', 'Умпа-лумпа', 'Orange guy', { t: ['color', '#ff8a00', 0.85], o: [['eyes', 0.2, 1.4]], s: 0.6 }); C('ch-zombie', '🧟', 'Зомби', 'Zombie', { t: ['color', '#7e9a58', 0.8], d: ['darkeyes'], s: 0 });
  C('ch-vampire', '🧛', 'Вампир', 'Vampire', { t: ['saturation', '#808080', 0.6], d: ['fangs', 'redlips'], s: 0.6 }); C('ch-robot', '🤖', 'Робот', 'Robot', { t: ['color', '#9aa5b5', 0.85], d: ['led'], s: 1 }); C('ch-skull', '💀', 'Скелет', 'Skeleton', { d: ['skull'] });
  C('ch-gold', '🥇', 'Золотая статуя', 'Gold statue', { t: ['color', '#ffc83d', 0.9], s: 1 }); C('ch-silver', '🥈', 'Серебряная статуя', 'Silver statue', { t: ['color', '#cfd6e0', 0.9], s: 1 }); C('ch-marble', '🏛️', 'Мраморная статуя', 'Marble statue', { t: ['saturation', '#808080', 1], s: 1 });
  C('ch-lava', '🌋', 'Лавовый человек', 'Lava man', { t: ['color', '#ff3d00', 0.9], d: ['darkeyes'] }); C('ch-ice', '🧊', 'Ледяной человек', 'Ice man', { t: ['color', '#9be8ff', 0.85], s: 0.9 }); C('ch-barbie', '👱', 'Барби', 'Plastic doll', { t: ['color', '#ff9cc7', 0.55], s: 1, o: [['eyes', 0.2, 1.3]], d: ['cheeks'] });
  C('ch-tomato', '🍅', 'Помидор', 'Tomato', { t: ['color', '#e62b1e', 0.8], o: [['head', 1.0, 1.15]] }); C('ch-pale', '🥛', 'Бледный', 'Pale', { t: ['screen', '#2b2b2b', 0.6], s: 0.6 }); C('ch-tan', '🏖️', 'Загорелый', 'Tanned', { t: ['multiply', '#d9a066', 0.6], s: 0.4 });
  C('ch-sunburn', '🥵', 'Обгорел', 'Sunburnt', { t: ['multiply', '#ff3a2a', 0.55], d: ['cheeks'] }); C('ch-sick', '🤢', 'Больной', 'Sick', { t: ['color', '#9ccc3a', 0.55], d: ['darkeyes'] }); C('ch-drunk', '🍻', 'Пьяный', 'Drunk', { o: [['eyes', 0.2, 0.7], ['nose', 0.22, 1.6]], d: ['rednose', 'cheeks'], a: 'wobble' });
  C('ch-cold', '🥶', 'Замёрз', 'Freezing', { t: ['color', '#7fb0ff', 0.4], d: ['rednose'], o: [['nose', 0.2, 1.3]] }); C('ch-blush', '😊', 'Смущённый', 'Blushing', { d: ['cheeks'], s: 0.5 }); C('ch-rainbow', '🌈', 'Радужный', 'Rainbow skin', { t: ['color', 'hue', 0.8], a: 'hue' });
  C('ch-disco', '🪩', 'Диско-лицо', 'Disco face', { t: ['color', 'hue', 0.85], a: 'huefast', o: [['eyes', 0.2, 1.5]] }); C('ch-grinch', '🎄', 'Гринч', 'Grinch', { t: ['color', '#6fcf3c', 0.8], o: [['nose', 0.2, 1.4], ['chin', 0.3, 1.3]], d: ['browsdark'] }); C('ch-clown', '🤡', 'Клоун-грим', 'Clown paint', { d: ['clownpaint'] });
  C('ch-ghost', '👻', 'Призрак', 'Ghost', { t: ['screen', '#bfe6ff', 0.85], d: ['blackeyes'] }); C('ch-grey', '👽', 'Серый пришелец', 'Grey alien', { t: ['color', '#9aa3a8', 0.85], o: [['eyes', 0.28, 2.6], ['chin', 0.35, 0.7], ['nose', 0.2, 0.5]], d: ['blackeyes'], s: 1 });
  C('ch-smurfette', '🧜', 'Русалка', 'Mermaid', { t: ['color', '#3ec9c0', 0.6], s: 0.8, o: [['eyes', 0.2, 1.4]] }); C('ch-purple', '🫐', 'Фиолетовый', 'Purple person', { t: ['color', '#a055e6', 0.85] }); C('ch-pink', '🦩', 'Розовый фламинго', 'Pink flamingo', { t: ['color', '#ff7fbf', 0.8], s: 0.5 }); C('ch-cyber', '🦾', 'Киборг', 'Cyborg', { t: ['color', '#88b6c9', 0.5], d: ['led'], s: 0.7 });
  // ---- age ----
  F('age', 'ag1', '👶', 'Малыш', 'Toddler', { o: [['head', 1.0, 1.4], ['eyes', 0.22, 1.6]], s: 1, d: ['cheeks'] }); F('age', 'ag2', '🧒', 'Ребёнок', 'Kid', { o: [['eyes', 0.21, 1.3], ['nose', 0.2, 0.8]], s: 0.8 }); F('age', 'ag3', '🧑‍🎤', 'Подросток', 'Teen', { s: 0.5, d: ['freckle'] });
  F('age', 'ag4', '✨', 'Молодость++', 'Youth max', { L: 'youth', s: 1, o: [['eyes', 0.21, 1.2]] }); F('age', 'ag5', '💫', 'Сияющая молодость', 'Glow-up', { L: 'youth', s: 1, t: ['soft-light', '#ffffff', 0.5], o: [['eyes', 0.22, 1.3], ['nose', 0.2, 0.85]] });
  F('age', 'ag6', '🧓', 'Древний старец', 'Ancient', { L: 'old', o: [['nose', 0.22, 1.4], ['ears', 0.3, 1.5]], t: ['saturation', '#808080', 0.5] }); F('age', 'ag7', '👴', 'Старый младенец', 'Baby-old (Button)', { L: 'old', o: [['head', 1.05, 1.5], ['eyes', 0.22, 1.5]] });
  F('age', 'ag8', '👵', 'Бабушка', 'Granny', { L: 'old', s: 0.5, o: [['eyes', 0.2, 1.2]], t: ['soft-light', '#ffd0e0', 0.35] });
  // ---- erase / clone ----
  F('paint', 'pn1', '🥚', 'Лысый', 'Bald', { d: ['bald'] }); F('paint', 'pn2', '😐', 'Без бровей', 'No eyebrows', { d: ['nobrows'] }); F('paint', 'pn3', '🫥', 'Без глаз', 'No eyes', { d: ['noeyes'] }); F('paint', 'pn4', '😶', 'Без рта', 'No mouth', { d: ['nomouth'] });
  F('paint', 'pn5', '🥚', 'Лысый и без бровей', 'Egg head', { d: ['bald', 'nobrows'] }); F('paint', 'pn6', '👁️', 'Циклоп', 'Cyclops', { d: ['cyclops'] }); F('paint', 'pn7', '🔮', 'Третий глаз', 'Third eye', { d: ['third'] }); F('paint', 'pn8', '🫥', 'Пустое лицо', 'Blank face', { d: ['noeyes', 'nomouth', 'nobrows'] });
  F('paint', 'pn9', '🐵', 'Четыре глаза', 'Four eyes', { d: ['fourth'] });
  // ---- animated ----
  F('anim', 'an1', '🎈', 'Дышащая голова', 'Breathing head', { o: [['head', 1.1, 1.7]], a: 'pulse' }); F('anim', 'an2', '💓', 'Сердцебиение лица', 'Heartbeat face', { o: [['head', 1.0, 1.5], ['eyes', 0.22, 1.7]], a: 'beat' }); F('anim', 'an3', '🤪', 'Дёрганые глаза', 'Twitchy eyes', { o: [['eyes', 0.22, 2.6]], a: 'wobble' });
  F('anim', 'an4', '🫨', 'Дрожащая рожа', 'Jittery face', { o: [['head', 1.0, 1.35]], a: 'jitter' }); F('anim', 'an5', '🗣️', 'Жующий рот', 'Chewing mouth', { o: [['mouth', 0.36, 2.0], ['cheeks', 0.24, 1.5]], a: 'pulse' }); F('anim', 'an6', '🌈', 'Радужная голова', 'Rainbow head', { t: ['color', 'hue', 0.7], a: 'hue', o: [['head', 1.0, 1.3]] });
  F('anim', 'an7', '🔊', 'Басы лицо', 'Bass face', { o: [['head', 1.1, 1.8], ['mouth', 0.3, 1.8]], a: 'beat' }); F('anim', 'an8', '🥴', 'Плывущее лицо', 'Swimmy face', { o: [['head', 1.1, 1.6]], a: 'wobble' });

  // ---------- engine ----------
  const frame = { n: 0, skin: 'rgb(200,150,120)' };
  function sampleSkin(snap, g) { if (frame.n++ % 12 === 0) { try { const t = cv('s1', 1, 1), [x, y] = g.P(205); t.x.drawImage(snap, x - 4, y - 4, 8, 8, 0, 0, 1, 1); const d = t.x.getImageData(0, 0, 1, 1).data; frame.skin = `rgb(${d[0]},${d[1]},${d[2]})`; } catch {} } return frame.skin; }
  const toPx = (g, lx, ly) => { const c = Math.cos(g.roll), s = Math.sin(g.roll); return [g.eyeC[0] + (lx * c - ly * s) * g.fw, g.eyeC[1] + (lx * s + ly * c) * g.fw]; };
  const ellipse = (g, cx, cy, rx, ry, n = 28) => Array.from({ length: n }, (_, i) => { const a = (i / n) * Math.PI * 2; return toPx(g, cx + Math.cos(a) * rx, cy + Math.sin(a) * ry); });
  const layer = (w, h, name) => cv(name, w, h);
  const paint = (ctx, g, w, h, polys, color, blurK) => { const t = layer(w, h, 'er'); for (const p of polys) featherPoly(t.x, p, g.fw * blurK, 'source-over', color); ctx.drawImage(t.c, 0, 0); };
  const patch = (ctx, snap, sx, sy, sr, dx, dy, dr) => { const d = Math.ceil(dr * 2), t = cv('patch', d, d); t.x.drawImage(snap, sx - sr, sy - sr, sr * 2, sr * 2, 0, 0, d, d); const gr = t.x.createRadialGradient(dr, dr, dr * 0.6, dr, dr, dr); gr.addColorStop(0, '#000'); gr.addColorStop(1, 'rgba(0,0,0,0)'); t.x.globalCompositeOperation = 'destination-in'; t.x.fillStyle = gr; t.x.fillRect(0, 0, d, d); ctx.drawImage(t.c, dx - dr, dy - dr); };
  const blob = (ctx, x, y, r, rgba) => { const g = ctx.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, rgba); g.addColorStop(1, rgba.replace(/[\d.]+\)$/, '0)')); ctx.fillStyle = g; ctx.fillRect(x - r, y - r, r * 2, r * 2); };
  const eyesAB = (g) => (g.eR[0] < g.eL[0] ? [g.eR, g.eL] : [g.eL, g.eR]);
  const DECOR = {
    cheeks: (c, snap, g) => { for (const i of [50, 280]) { const [x, y] = g.P(i); blob(c, x, y, g.fw * 0.17, 'rgba(255,70,110,0.55)'); } },
    rednose: (c, snap, g) => { const [x, y] = g.P(1); blob(c, x, y + g.fw * 0.01, g.fw * 0.14, 'rgba(255,40,40,0.75)'); },
    clownnose: (c, snap, g) => { const [x, y] = g.P(1); c.fillStyle = '#ff2d2d'; c.beginPath(); c.arc(x, y, g.fw * 0.1, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.6)'; c.beginPath(); c.arc(x - g.fw * 0.03, y - g.fw * 0.035, g.fw * 0.03, 0, 7); c.fill(); },
    pignose: (c, snap, g) => { const [x, y] = g.P(1); c.fillStyle = 'rgba(255,150,170,.9)'; c.beginPath(); c.ellipse(x, y, g.fw * 0.12, g.fw * 0.09, g.roll, 0, 7); c.fill(); c.fillStyle = '#7a2a3a'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(x + s * g.fw * 0.045, y, g.fw * 0.02, g.fw * 0.03, 0, 0, 7); c.fill(); } },
    darkeyes: (c, snap, g, w, h) => { const t = layer(w, h, 'dk'); for (const e of eyesAB(g)) { const [lx, ly] = g.L(e); featherPoly(t.x, ellipse(g, lx, ly + 0.05, 0.14, 0.1), g.fw * 0.06, 'source-over', 'rgba(40,10,50,.75)'); }; c.drawImage(t.c, 0, 0); },
    blackeyes: (c, snap, g) => { for (const [e, s] of [[eyesAB(g)[0], 1], [eyesAB(g)[1], -1]]) { c.save(); c.translate(e[0], e[1]); c.rotate(g.roll + s * 0.35); c.fillStyle = '#070707'; c.beginPath(); c.ellipse(0, 0, g.fw * 0.17, g.fw * 0.09, 0, 0, 7); c.fill(); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(-g.fw * 0.05, -g.fw * 0.02, g.fw * 0.014, 0, 7); c.fill(); c.restore(); } },
    led: (c, snap, g) => { for (const e of eyesAB(g)) { c.save(); c.shadowColor = '#00e5ff'; c.shadowBlur = 20; c.fillStyle = '#00e5ff'; c.beginPath(); c.arc(e[0], e[1], g.fw * 0.055, 0, 7); c.fill(); c.restore(); } c.strokeStyle = 'rgba(40,60,80,.7)'; c.lineWidth = Math.max(1, g.fw * 0.006); const [mx, my] = g.mouth; for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(mx + i * g.fw * 0.05, my - g.fw * 0.04); c.lineTo(mx + i * g.fw * 0.05, my + g.fw * 0.05); c.stroke(); } },
    horns: (c, snap, g) => inFace(c, g, (L) => { const t = L(10)[1]; for (const s of [-1, 1]) { c.fillStyle = '#9d0208'; c.beginPath(); c.moveTo(s * 0.18, t + 0.1); c.quadraticCurveTo(s * 0.34, t - 0.18, s * 0.2, t - 0.42); c.quadraticCurveTo(s * 0.5, t - 0.2, s * 0.42, t + 0.14); c.fill(); } }),
    fangs: (c, snap, g) => inFace(c, g, (L) => { const l = L(61), r = L(291); c.fillStyle = '#fff'; for (const [p, d] of [[l, 1], [r, -1]]) { c.beginPath(); c.moveTo(p[0] + d * 0.02 - 0.025, p[1] - 0.02); c.lineTo(p[0] + d * 0.02 + 0.025, p[1] - 0.02); c.lineTo(p[0] + d * 0.02, p[1] + 0.12); c.closePath(); c.fill(); } }),
    redlips: (c, snap, g, w, h) => { const t = layer(w, h, 'rl'); featherPoly(t.x, g.poly(LIPS), g.fw * 0.015, 'source-over', '#b0001c'); c.save(); c.globalAlpha = 0.8; c.globalCompositeOperation = 'multiply'; c.drawImage(t.c, 0, 0); c.restore(); },
    browsdark: (c, snap, g, w, h) => { const t = layer(w, h, 'bd'); for (const b of [BROW_R, BROW_L]) featherPoly(t.x, g.poly(b.slice(0, 5)).concat(g.poly(b.slice(5)).reverse()), g.fw * 0.02, 'source-over', 'rgba(20,35,15,.85)'); c.drawImage(t.c, 0, 0); },
    freckle: (c, snap, g) => inFace(c, g, (L) => { const n = L(1)[1]; let s = 9; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647); c.fillStyle = 'rgba(150,80,40,.7)'; for (let i = 0; i < 24; i++) { c.beginPath(); c.arc((i % 2 ? 1 : -1) * (0.08 + r() * 0.28), n - 0.1 + r() * 0.12, 0.011 + r() * 0.01, 0, 7); c.fill(); } }),
    clownpaint: (c, snap, g, w, h) => { tintSkin(c, g, w, h, 'source-over', '#f7f7f2', 0.92); const [x, y] = g.P(1); c.fillStyle = '#e8111b'; c.beginPath(); c.arc(x, y, g.fw * 0.1, 0, 7); c.fill(); for (const e of eyesAB(g)) { c.fillStyle = '#2b6cff'; c.save(); c.translate(e[0], e[1] - g.fw * 0.12); c.rotate(Math.PI / 4); c.fillRect(-g.fw * 0.05, -g.fw * 0.05, g.fw * 0.1, g.fw * 0.1); c.restore(); } c.strokeStyle = '#e8111b'; c.lineWidth = g.fw * 0.06; c.lineCap = 'round'; const [mx, my] = g.mouth; c.beginPath(); c.moveTo(mx - g.fw * 0.28, my - g.fw * 0.06); c.quadraticCurveTo(mx, my + g.fw * 0.2, mx + g.fw * 0.28, my - g.fw * 0.06); c.stroke(); },
    skull: (c, snap, g, w, h) => { tintSkin(c, g, w, h, 'source-over', '#efede6', 0.93); for (const e of eyesAB(g)) { c.fillStyle = '#0a0a0a'; c.beginPath(); c.ellipse(e[0], e[1], g.fw * 0.12, g.fw * 0.1, g.roll, 0, 7); c.fill(); } const [x, y] = g.P(1); c.fillStyle = '#0a0a0a'; c.beginPath(); c.moveTo(x, y - g.fw * 0.05); c.lineTo(x - g.fw * 0.045, y + g.fw * 0.05); c.lineTo(x + g.fw * 0.045, y + g.fw * 0.05); c.fill(); const [mx, my] = g.mouth; c.strokeStyle = '#0a0a0a'; c.lineWidth = g.fw * 0.012; c.beginPath(); c.moveTo(mx - g.fw * 0.22, my); c.lineTo(mx + g.fw * 0.22, my); c.stroke(); for (let i = -4; i <= 4; i++) { c.beginPath(); c.moveTo(mx + i * g.fw * 0.05, my - g.fw * 0.05); c.lineTo(mx + i * g.fw * 0.05, my + g.fw * 0.05); c.stroke(); } },
    bald: (c, snap, g, w, h) => { const col = sampleSkin(snap, g); const t = L10(g); paint(c, g, w, h, [ellipse(g, 0, t - 0.1, 0.52, 0.42)], col, 0.07); const hl = layer(w, h, 'hl'); featherPoly(hl.x, ellipse(g, -0.1, t - 0.12, 0.14, 0.07), g.fw * 0.05, 'source-over', 'rgba(255,255,255,.35)'); c.drawImage(hl.c, 0, 0); },
    nobrows: (c, snap, g, w, h) => paint(c, g, w, h, [BROW_R, BROW_L].map((b) => g.poly(b.slice(0, 5)).concat(g.poly(b.slice(5)).reverse())), sampleSkin(snap, g), 0.03),
    noeyes: (c, snap, g, w, h) => paint(c, g, w, h, [g.poly(EYE_R), g.poly(EYE_L)], sampleSkin(snap, g), 0.035),
    nomouth: (c, snap, g, w, h) => paint(c, g, w, h, [g.poly(LIPS)], sampleSkin(snap, g), 0.04),
    cyclops: (c, snap, g, w, h) => { const [a, b] = eyesAB(g); const col = sampleSkin(snap, g); paint(c, g, w, h, [g.poly(EYE_R), g.poly(EYE_L)], col, 0.035); const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2 - g.fw * 0.02; const d = Math.hypot(a[0] - b[0], a[1] - b[1]); patch(c, snap, a[0], a[1], g.fw * 0.12, mx, my, d * 0.62); },
    third: (c, snap, g) => { const [a, b] = eyesAB(g); const [fx, fy] = toPx(g, 0, L10(g) + 0.2); patch(c, snap, a[0], a[1], g.fw * 0.12, fx, fy, g.fw * 0.15); },
    fourth: (c, snap, g) => { const [a, b] = eyesAB(g); patch(c, snap, a[0], a[1], g.fw * 0.12, ...toPx(g, -0.3, -0.27), g.fw * 0.13); patch(c, snap, b[0], b[1], g.fw * 0.12, ...toPx(g, 0.3, -0.27), g.fw * 0.13); },
  };
  const L10 = (g) => { const p = g.P(10), dx = p[0] - g.eyeC[0], dy = p[1] - g.eyeC[1], c = Math.cos(-g.roll), s = Math.sin(-g.roll); return (dx * s + dy * c) / g.fw; };
  const POS = (g, at) => {
    const P = g.P, [a, b] = eyesAB(g); const dn = (p, k) => toPx(g, ...[(p[0] - g.eyeC[0]) / g.fw, (p[1] - g.eyeC[1]) / g.fw + k].map((v, i) => v));
    switch (at) {
      case 'eyes': return [a, b]; case 'eyeA': return [a]; case 'eyeB': return [b]; case 'nose': return [P(1)]; case 'mouth': return [g.mouth]; case 'lips': return [g.mouth]; case 'head': return [dn(P(168), 0.2)]; case 'chin': return [dn(P(152), -0.06)];
      case 'fore': return [dn(P(10), 0.14)]; case 'cheeks': return [P(50), P(280)]; case 'jaw': return [P(172), P(397)]; case 'ears': return [P(234), P(454)]; default: return [];
    }
  };
  function apply(ctx, snap, g, w, h, d, now) {
    if (d.L) legacyFace(d.L, ctx, snap, g, w, h);
    if (d.o) {
      const sn = d.L ? (() => { const t = cv('snapL', w, h); t.x.drawImage(ctx.canvas, 0, 0); return t.c; })() : snap;
      for (const [at, r, k] of d.o) {
        let kk = k;
        const pts = POS(g, at);
        pts.forEach((p, i) => {
          let m = 1;
          if (d.a === 'pulse') m = 0.5 + 0.5 * Math.sin(now / 280); else if (d.a === 'beat') m = Math.max(0, Math.sin(now / 160)) ** 3; else if (d.a === 'wobble') m = 0.5 + 0.5 * Math.sin(now / 220 + i * Math.PI); else if (d.a === 'jitter') m = 0.6 + 0.4 * Math.random();
          const kf = d.a && d.a !== 'hue' && d.a !== 'huefast' ? 1 + (kk - 1) * m : kk;
          bulge(ctx, sn, p[0], p[1], r * g.fw, kf);
        });
      }
    }
    if (d.s || d.t || d.d) {
      const s2 = cv('snap2', w, h); s2.x.drawImage(ctx.canvas, 0, 0);
      if (d.s) smoothSkin(ctx, s2.c, g, w, h, d.s);
      if (d.t) { let [op, col, al] = d.t; if (col === 'hue') col = `hsl(${(now / (d.a === 'huefast' ? 6 : 18)) % 360},90%,55%)`; tintSkin(ctx, g, w, h, op, col, al); }
      if (d.d) for (const n of d.d) DECOR[n]?.(ctx, s2.c, g, w, h, now);
    }
  }
  return { list, defs, groups, apply };
}
