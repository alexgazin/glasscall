// The words of the games ("Крокодил", "Угадай слово"). They live on the server only: a page gets one word at a time, and only the page of the person who draws it (or everybody, once the round is over).
// One word each, no names, nothing frightening: a child of seven and a grandmother play together. e = easy (a child draws it), m = middle, h = hard (scenes, feelings, work, ideas). The key of each line is its subject, shown as a hint in "Угадай слово".
const L = (o) => Object.entries(o).flatMap(([th, s]) => s.trim().split(/\s+/).map((w) => [w, th]));
export const WORDS = {
  ru: {
    e: L({
      an: 'кот собака рыба птица заяц медведь лиса волк слон жираф мышь корова лошадь свинья курица утка петух ёжик лягушка змея бабочка пчела паук черепаха лев тигр обезьяна пингвин',
      fd: 'яблоко груша банан арбуз морковь торт хлеб сыр яйцо мороженое конфета лимон клубника суп пицца чай огурец помидор гриб',
      hm: 'дом окно дверь стол стул кровать лампа чашка ложка вилка ключ часы книга зонт мяч кукла карандаш ножницы свеча телефон корзина подушка лестница',
      nt: 'солнце луна звезда дерево цветок облако дождь снег гора река море радуга лист трава ёлка молния',
      tr: 'машина автобус поезд самолёт корабль лодка велосипед ракета трактор грузовик',
      wr: 'шапка шарф носок сапог платье юбка рубашка перчатка очки корона',
      bd: 'рука нога глаз нос ухо зубы сердце усы борода',
      fn: 'снеговик подарок шарик качели санки пирамида барабан гитара',
    }),
    m: L({
      an: 'крокодил верблюд кенгуру дельфин осьминог белка бобёр сова попугай страус павлин улитка муравей стрекоза гусеница носорог бегемот зебра краб акула кит цыплёнок',
      fd: 'пельмени блины борщ бутерброд макароны каша кукуруза виноград ананас вишня тыква капуста шоколад печенье варенье компот шашлык попкорн',
      hm: 'чайник утюг пылесос холодильник зеркало диван ковёр будильник фонарик молоток метла ведро кастрюля сковорода рюкзак чемодан ванна мыло полотенце телевизор компьютер аквариум',
      nt: 'вулкан остров водопад пустыня лес озеро кактус ромашка подсолнух берёза сосулька туман ветер закат листопад гроза созвездие пещера',
      tr: 'вертолёт трамвай троллейбус метро мотоцикл самокат парусник экскаватор парашют светофор подлодка',
      pr: 'врач повар пожарный учитель космонавт художник клоун пират рыбак почтальон строитель водитель парикмахер балерина король принцесса волшебник рыцарь',
      wr: 'пижама галстук варежки купальник туфли валенки пуговица карман ремень бусы',
      pl: 'замок мельница маяк цирк зоопарк больница школа магазин стадион театр мост фонтан аптека',
      fn: 'фейерверк хоккей футбол шахматы домино карусель хоровод каток удочка батут кубики скакалка',
    }),
    h: L({
      an: 'хамелеон ленивец скорпион динозавр ящерица светлячок медуза пеликан фламинго броненосец',
      hm: 'мясорубка микроволновка отвёртка сквозняк уборка ремонт розетка прищепка напёрсток термометр микроскоп',
      nt: 'гравитация землетрясение невесомость эхо горизонт метель весна затмение отражение засуха',
      pr: 'археолог дирижёр сыщик изобретатель фокусник садовник ветеринар режиссёр переводчик библиотекарь сосед близнецы великан невидимка',
      pl: 'библиотека аэропорт лабиринт обсерватория музей перекрёсток вокзал ярмарка подземелье',
      fn: 'рыбалка танец новоселье путешествие прятки каникулы карнавал экскурсия пикник репетиция',
      id: 'дружба сон мечта тишина удивление смех радость лень скука секрет время привычка ошибка победа терпение щекотка вдохновение приключение воспоминание будущее',
    }),
  },
  en: {
    e: L({
      an: 'cat dog fish bird rabbit bear fox wolf elephant giraffe mouse cow horse pig chicken duck frog snake butterfly bee spider turtle lion tiger monkey penguin',
      fd: 'apple pear banana watermelon carrot cake bread cheese egg candy lemon strawberry soup pizza tea cucumber tomato mushroom',
      hm: 'house window door table chair bed lamp cup spoon fork key clock book umbrella ball doll pencil scissors candle phone basket pillow ladder',
      nt: 'sun moon star tree flower cloud rain snow mountain river sea rainbow leaf grass lightning',
      tr: 'car bus train plane ship boat bicycle rocket tractor truck',
      wr: 'hat scarf sock boot dress skirt shirt glove glasses crown',
      bd: 'hand foot eye nose ear teeth heart beard',
      fn: 'snowman present balloon swing sledge pyramid drum guitar',
    }),
    m: L({
      an: 'crocodile camel kangaroo dolphin octopus squirrel beaver owl parrot ostrich peacock snail dragonfly caterpillar rhino zebra crab shark whale',
      fd: 'pancakes sandwich pasta corn grapes pineapple cherry pumpkin cabbage chocolate biscuit jam popcorn hamburger',
      hm: 'kettle iron fridge mirror sofa carpet torch hammer broom bucket saucepan backpack suitcase bathtub soap towel television computer aquarium',
      nt: 'volcano island waterfall desert forest lake cactus daisy sunflower icicle fog wind sunset thunderstorm cave',
      tr: 'helicopter tram underground motorcycle scooter sailboat excavator parachute submarine',
      pr: 'doctor cook firefighter teacher astronaut artist clown pirate fisherman postman builder driver hairdresser ballerina king princess wizard knight',
      wr: 'pyjamas tie mittens swimsuit shoes button pocket belt necklace',
      pl: 'castle windmill lighthouse circus zoo hospital school shop stadium theatre bridge fountain pharmacy',
      fn: 'fireworks hockey football chess dominoes carousel trampoline skating',
    }),
    h: L({
      an: 'chameleon sloth scorpion dinosaur lizard firefly jellyfish pelican flamingo',
      hm: 'microwave screwdriver cleaning socket thermometer microscope repair',
      nt: 'gravity earthquake weightlessness echo horizon blizzard spring eclipse reflection drought',
      pr: 'archaeologist conductor detective inventor magician gardener vet director translator librarian neighbour twins giant',
      pl: 'library airport labyrinth observatory museum crossroads station market dungeon',
      fn: 'fishing dance journey holidays carnival excursion picnic rehearsal',
      id: 'friendship dream silence surprise laughter joy laziness boredom secret time habit mistake victory patience inspiration adventure memory future',
    }),
  },
};
