export function createSeedData() {
  const now = Date.now();
  const min = 60 * 1000;
  const hour = 60 * min;

  const users = [
    {
      id: 'u-njanos',
      name: 'Nagy János',
      email: 'n.janos24@nlgbp.hu',
      role: 'student',
      classGroup: '11.B',
      entryYear: 24,
      initials: 'NJ',
      color: '#e11d48',
      status: 'online',
      bio: '11.B műszaki tagozat · Nagy László Gimnázium'
    },
    {
      id: 'u-kdora',
      name: 'Kovács Dóra',
      email: 'k.dora24@nlgbp.hu',
      role: 'student',
      classGroup: '11.B',
      entryYear: 24,
      initials: 'KD',
      color: '#0284c7',
      status: 'online',
      bio: '11.B tanuló'
    },
    {
      id: 'u-smarton',
      name: 'Szabó Márton',
      email: 's.marton24@nlgbp.hu',
      role: 'student',
      classGroup: '11.B',
      entryYear: 24,
      initials: 'SM',
      color: '#059669',
      status: 'away',
      bio: '11.B műszaki · C# és fizika szakkör'
    },
    {
      id: 'u-teszter',
      name: 'Tóth Eszter',
      email: 't.eszter24@nlgbp.hu',
      role: 'student',
      classGroup: '11.bc',
      entryYear: 24,
      initials: 'TE',
      color: '#9333ea',
      status: 'online',
      bio: '11.B / 11.bc nyelvi csoport'
    },
    {
      id: 'u-palfi',
      name: 'Dr. Pálfi Attila',
      email: 'p.attila@nlgbp.hu',
      role: 'teacher',
      classGroup: 'Staff',
      subjects: ['Matematika', 'Fizika'],
      classes: ['11.B', '10.B', '12.A'],
      initials: 'PA',
      color: '#4f46e5',
      status: 'online',
      bio: 'Matematika–fizika szakos tanár · Műszaki tagozat'
    },
    {
      id: 'u-skzs',
      name: 'Szalai Kovács Zsuzsanna',
      email: 's.k.zsuzsa@nlgbp.hu',
      role: 'teacher',
      classGroup: 'Staff',
      subjects: ['Digitális kultúra', 'Angol / Csoport'],
      classes: ['11.B', '11.bc', '9.A'],
      initials: 'SZ',
      color: '#16a34a',
      status: 'online',
      bio: 'Digitális kultúra és programozás oktató'
    },
    {
      id: 'u-horvath',
      name: 'Horváth Eszter',
      email: 'h.eszter@nlgbp.hu',
      role: 'teacher',
      classGroup: 'Staff',
      subjects: ['Magyar nyelv és irodalom', 'Történelem'],
      classes: ['11.B', '10.B'],
      initials: 'HE',
      color: '#a16207',
      status: 'online',
      bio: 'Magyar–történelem szakos tanár · 11.B osztályfőnök'
    }
  ];

  const teams = [
    {
      id: 't-digkult',
      name: '11.B digitális kultúra műszaki',
      subject: 'Digitális kultúra',
      classGroup: '11.B',
      badge: 'C#',
      badgeBg: '#512bd4',
      teacherId: 'u-skzs',
      memberIds: ['u-skzs', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: 'C# programozás, adatbázisok és webfejlesztés a 11.B műszaki csoport számára.'
    },
    {
      id: 't-ipari',
      name: 'Ipari forradalmak 11.B 2026',
      subject: 'Történelem',
      classGroup: '11.B',
      badge: 'IB',
      badgeBg: '#6d5dfc',
      teacherId: 'u-horvath',
      memberIds: ['u-horvath', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: 'Történelem projekt és forráselemzés: Első és második ipari forradalom.'
    },
    {
      id: 't-matek',
      name: '11. B matematika (műszaki)',
      subject: 'Matematika',
      classGroup: '11.B',
      badge: '11.B',
      badgeBg: '#1d4ed8',
      teacherId: 'u-palfi',
      memberIds: ['u-palfi', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: 'Függvénytan, másodfokú egyenletek, trigonometria és vektorok.'
    },
    {
      id: 't-skzs',
      name: '11.bc ( S.K.Zs. )',
      subject: 'Informatika csoport',
      classGroup: '11.bc',
      badge: 'SK',
      badgeBg: '#15803d',
      teacherId: 'u-skzs',
      memberIds: ['u-skzs', 'u-njanos', 'u-teszter'],
      hiddenBy: [],
      description: '11.bc bontott csoport — Szalai Kovács Zsuzsanna.'
    },
    {
      id: 't-fizika',
      name: '11.B műszaki_Fizika_PA',
      subject: 'Fizika',
      classGroup: '11.B',
      badge: 'FIZ',
      badgeBg: '#374151',
      teacherId: 'u-palfi',
      memberIds: ['u-palfi', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: 'Kinematika, dinamika, rezgések és hullámtan — Dr. Pálfi Attila.'
    },
    {
      id: 't-magyar',
      name: '11. B magyar',
      subject: 'Magyar nyelv és irodalom',
      classGroup: '11.B',
      badge: '11B',
      badgeBg: '#9d8589',
      teacherId: 'u-horvath',
      memberIds: ['u-horvath', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: 'Irodalmi elemzések, fogalmazások és érettségi felkészítés.'
    },
    {
      id: 't-11b',
      name: '11. B',
      subject: 'Osztályfőnöki',
      classGroup: '11.B',
      badge: '1B',
      badgeBg: '#0078d4',
      teacherId: 'u-horvath',
      memberIds: ['u-horvath', 'u-palfi', 'u-skzs', 'u-njanos', 'u-kdora', 'u-smarton'],
      hiddenBy: [],
      description: '11.B osztály közös üzenőfala, osztályfőnöki közlemények és kirándulások.'
    },
    {
      id: 't-10b-matek',
      name: '10.B matematika',
      subject: 'Matematika',
      classGroup: '10.B',
      badge: '10B',
      badgeBg: '#0f766e',
      teacherId: 'u-palfi',
      memberIds: ['u-palfi'],
      hiddenBy: [],
      description: '10.B osztály matematika csoport (tanári nézetben osztály szerint rendezve).'
    },
    {
      id: 't-9a-digkult',
      name: '9.A digitális kultúra',
      subject: 'Digitális kultúra',
      classGroup: '9.A',
      badge: '9A',
      badgeBg: '#7c3aed',
      teacherId: 'u-skzs',
      memberIds: ['u-skzs'],
      hiddenBy: [],
      description: '9.A alapozó digitális kultúra és algoritmusok.'
    }
  ];

  const sheets = [
    {
      id: 's-math-graph',
      title: 'Másodfokú és lineáris függvények metszéspontja',
      kind: 'graph',
      teamId: 't-matek',
      authorId: 'u-palfi',
      published: true,
      createdAt: now - 4 * hour,
      updatedAt: now - 3 * hour,
      pages: [
        {
          id: 'p-1',
          type: 'graph',
          name: 'Függvényábrázolás',
          graphConfig: {
            xMin: -6,
            xMax: 6,
            yMin: -6,
            yMax: 8,
            showGrid: true,
            functions: [
              { id: 'fn-1', expr: 'x^2 - 4', color: '#60a5fa', label: 'f(x)' },
              { id: 'fn-2', expr: '2*x - 1', color: '#f472b6', label: 'g(x)' }
            ]
          },
          strokes: [
            {
              tool: 'pen',
              color: '#fbbf24',
              width: 3,
              points: [
                { x: 545, y: 185 },
                { x: 560, y: 165 },
                { x: 580, y: 155 }
              ]
            }
          ],
          notes: [
            {
              id: 'n-1',
              x: 32,
              y: 28,
              text: 'Metszéspontok: x² - 4 = 2x - 1  =>  x₁ = -1 (y = -3),  x₂ = 3 (y = 5)',
              color: '#fef08a'
            }
          ]
        },
        {
          id: 'p-2',
          type: 'squared',
          name: 'Levezetés (kockás lap)',
          strokes: [],
          notes: [
            {
              id: 'n-2',
              x: 48,
              y: 44,
              text: 'Algebrai ellenőrzés:\nx² - 2x - 3 = 0\n(x - 3)(x + 1) = 0\nTehát x₁ = 3, x₂ = -1.\n\nGyökök (f(x)=0): x = ±2.',
              color: '#e5e7eb'
            }
          ]
        }
      ]
    },
    {
      id: 's-phys-board',
      title: 'Ferde hajítás — vektorok és táblavázlat',
      kind: 'whiteboard',
      teamId: 't-fizika',
      authorId: 'u-palfi',
      published: true,
      createdAt: now - 6 * hour,
      updatedAt: now - 5 * hour,
      pages: [
        {
          id: 'p-phys-1',
          type: 'whiteboard',
          name: 'Tábla 1',
          strokes: [
            {
              tool: 'line',
              color: '#9ca3af',
              width: 2,
              points: [{ x: 110, y: 420 }, { x: 760, y: 420 }]
            },
            {
              tool: 'line',
              color: '#9ca3af',
              width: 2,
              points: [{ x: 110, y: 420 }, { x: 110, y: 110 }]
            },
            {
              tool: 'arrow',
              color: '#38bdf8',
              width: 4,
              points: [{ x: 110, y: 420 }, { x: 250, y: 270 }]
            },
            {
              tool: 'pen',
              color: '#f43f5e',
              width: 3,
              points: [
                { x: 110, y: 420 },
                { x: 210, y: 310 },
                { x: 330, y: 240 },
                { x: 450, y: 225 },
                { x: 570, y: 260 },
                { x: 680, y: 345 },
                { x: 740, y: 420 }
              ]
            }
          ],
          notes: [
            {
              id: 'n-phys-1',
              x: 270,
              y: 120,
              text: 'v₀ₓ = v₀ · cos(α)\nv₀ᵧ = v₀ · sin(α)\nh_max = v₀ᵧ² / (2g)',
              color: '#93c5fd'
            },
            {
              id: 'n-phys-2',
              x: 165,
              y: 250,
              text: 'v₀ vektor',
              color: '#38bdf8'
            }
          ]
        }
      ]
    },
    {
      id: 's-magyar-lined',
      title: 'Arany János: Epikai és lírai művek vázlata',
      kind: 'lined',
      teamId: 't-magyar',
      authorId: 'u-horvath',
      published: true,
      createdAt: now - 18 * hour,
      updatedAt: now - 17 * hour,
      pages: [
        {
          id: 'p-magy-1',
          type: 'lined',
          name: 'Vázlat (vonalas lap)',
          strokes: [],
          notes: [
            {
              id: 'n-magy-1',
              x: 110,
              y: 44,
              text: '1. Nagykőrösi balladák jellemzői:\n- Szaggatott előadásmód ("balladai homály")\n- Lélektani mélység és bűnhődés motívuma\n- Párbeszédes, drámai szerkezet\n\n2. Példák: Ágnes asszony, V. László, Szondi két apródja',
              color: '#1e293b'
            }
          ]
        }
      ]
    },
    {
      id: 's-digkult-blank',
      title: 'C# OOP — Osztályhierarchia és interfészek',
      kind: 'blank',
      teamId: 't-digkult',
      authorId: 'u-skzs',
      published: true,
      createdAt: now - 24 * hour,
      updatedAt: now - 22 * hour,
      pages: [
        {
          id: 'p-dig-1',
          type: 'blank',
          name: 'Sima lap',
          strokes: [
            {
              tool: 'rect',
              color: '#7c3aed',
              width: 3,
              points: [{ x: 140, y: 120 }, { x: 380, y: 230 }]
            },
            {
              tool: 'rect',
              color: '#2563eb',
              width: 3,
              points: [{ x: 470, y: 120 }, { x: 710, y: 230 }]
            },
            {
              tool: 'arrow',
              color: '#475569',
              width: 3,
              points: [{ x: 470, y: 175 }, { x: 385, y: 175 }]
            }
          ],
          notes: [
            {
              id: 'n-dig-1',
              x: 160,
              y: 142,
              text: 'abstract class Felhasznalo\n+ Nev: string\n+ Email: string (@nlgbp.hu)',
              color: '#1e293b'
            },
            {
              id: 'n-dig-2',
              x: 490,
              y: 142,
              text: 'class Tanulo : Felhasznalo\n+ Osztaly: string\n+ BeiratkozasEve: int',
              color: '#1e293b'
            }
          ]
        }
      ]
    }
  ];

  const posts = [
    {
      id: 'post-1',
      teamId: 't-matek',
      authorId: 'u-palfi',
      title: 'Holnapi dolgozat előkészítő — függvényábrázolás',
      body: 'Sziasztok 11.B! Feltöltöttem a mai órai grafikonokat és a kockás lapos levezetést. Nyissátok meg a csatolt lapot, és próbáljátok ki az x = -1 és x = 3 metszéspontok ellenőrzését!',
      sheetId: 's-math-graph',
      createdAt: now - 3 * hour,
      reactions: { '👍': ['u-njanos', 'u-kdora'], '🎉': ['u-smarton'] },
      replies: [
        {
          id: 'rep-1',
          authorId: 'u-njanos',
          body: 'Köszönjük tanár úr! A második kockás oldalon is teljesen érthető a gyöktényezős felírás.',
          createdAt: now - 2.5 * hour
        },
        {
          id: 'rep-2',
          authorId: 'u-palfi',
          body: 'Szuper, ha bármi kérdés van, írjatok itt vagy chaten!',
          createdAt: now - 2 * hour
        }
      ]
    },
    {
      id: 'post-2',
      teamId: 't-fizika',
      authorId: 'u-palfi',
      title: 'Ferde hajítás táblavázlat',
      body: 'A mai táblakép elérhető alább. Figyeljetek a szinuszos és koszinuszos komponensek szétválasztására!',
      sheetId: 's-phys-board',
      createdAt: now - 5 * hour,
      reactions: { '👍': ['u-njanos'] },
      replies: []
    },
    {
      id: 'post-3',
      teamId: 't-digkult',
      authorId: 'u-skzs',
      title: 'C# Öröklődés gyakorló feladatlap',
      body: 'Kedves 11.B! Csatoltam a mai OOP ábrát sima lapon. A jövő heti órán az NLG iskolai email rendszer (`n.janos24@nlgbp.hu`) osztályait fogjuk modellezni.',
      sheetId: 's-digkult-blank',
      createdAt: now - 22 * hour,
      reactions: { '❤️': ['u-njanos', 'u-smarton'] },
      replies: []
    },
    {
      id: 'post-4',
      teamId: 't-magyar',
      authorId: 'u-horvath',
      title: 'Arany János balladák — órai vonalas jegyzet',
      body: 'Itt találjátok a mai vázlatot a vonalas lapon. A kiselőadásokhoz használjátok nyugodtan kiindulásnak.',
      sheetId: 's-magyar-lined',
      createdAt: now - 17 * hour,
      reactions: { '👍': ['u-kdora', 'u-njanos'] },
      replies: []
    },
    {
      id: 'post-5',
      teamId: 't-11b',
      authorId: 'u-horvath',
      title: 'Pénteki osztályfőnöki információk',
      body: 'Sziasztok! Pénteken a 6. órában az osztályteremben beszéljük át a tavaszi kirándulás időpontját. Kérlek jelezzetek vissza!',
      sheetId: null,
      createdAt: now - 8 * hour,
      reactions: { '👍': ['u-njanos', 'u-kdora', 'u-smarton'] },
      replies: []
    }
  ];

  const chats = [
    {
      id: 'c-1',
      participantIds: ['u-njanos', 'u-palfi'],
      title: null,
      messages: [
        {
          id: 'm-1',
          senderId: 'u-njanos',
          text: 'Jó napot Tanár úr! A 4. feladatnál a parabolának mindig két zérushelye van?',
          createdAt: now - 90 * min
        },
        {
          id: 'm-2',
          senderId: 'u-palfi',
          text: 'Szia János! Csak ha a diszkrimináns pozitív (D > 0). Nézd meg a 11. B matematika csoportba feltöltött grafikont!',
          createdAt: now - 75 * min
        }
      ]
    },
    {
      id: 'c-2',
      participantIds: ['u-njanos', 'u-kdora'],
      title: null,
      messages: [
        {
          id: 'm-3',
          senderId: 'u-kdora',
          text: 'Szia János! Megcsináltad már a digitális kultúra C# feladatot?',
          createdAt: now - 50 * min
        },
        {
          id: 'm-4',
          senderId: 'u-njanos',
          text: 'Igen, épp most nézem Zsuzsa tanárnő vázlatát a ChatNLG-ben!',
          createdAt: now - 40 * min
        }
      ]
    },
    {
      id: 'c-3',
      participantIds: ['u-njanos', 'u-skzs'],
      title: null,
      messages: [
        {
          id: 'm-5',
          senderId: 'u-skzs',
          text: 'Szia János, szuper lett a tegnapi projekted az nlgbp.hu email-formátummal!',
          createdAt: now - 12 * hour
        }
      ]
    }
  ];

  return {
    school: {
      name: 'Nagy László Általános Iskola és Gimnázium',
      shortName: 'Nagy László Gimnázium (NLG)',
      domain: 'nlgbp.hu'
    },
    users,
    teams,
    sheets,
    posts,
    chats
  };
}
