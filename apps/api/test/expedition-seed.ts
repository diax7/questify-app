import { DEFAULT_LAYOUT } from "@questify/shared";
import type { Client } from "pg";
import { createStaff } from "#test/support/auth-app";

const words = (en: string, ar: string) => ({ en, ar });
const choice = (id: string, en: string, ar: string) => ({ id, text: words(en, ar) });

const trailLayout = {
  ...DEFAULT_LAYOUT,
  looks: { ...DEFAULT_LAYOUT.looks, ranking: { layout: "podium", scores: "shown" } },
  info: { ...DEFAULT_LAYOUT.info, hidden: [] },
  content: {
    ...DEFAULT_LAYOUT.content,
    about: words(
      "Follow the lanterns through Wadi Hanifah. Read the gate lantern, play a round in the souk and meet the guide at the falcon tent. The sky deck overlooks the parade.",
      "تتبّع الفوانيس في وادي حنيفة. اقرأ كلمة السر على فانوس البوابة، والعب جولة في السوق، ثم التقِ بالمرشد في خيمة الصقور. من شرفة النجوم يمكنك مشاهدة الموكب.",
    ),
    page: {
      title: words("Parade guide", "دليل الموكب"),
      blocks: [
        {
          kind: "text",
          text: words(
            "Start at the lantern gate. Cross the bridge and follow the lights to the sky deck.",
            "ابدأ من بوابة الفوانيس. اعبر الجسر واتبع الأضواء حتى شرفة النجوم.",
          ),
        },
        {
          kind: "text",
          text: words(
            "Pick up paper and a light at the craft pavilion. The falcon tent is our meeting point after the parade.",
            "استلم الورق والمصباح من جناح الحرف. نلتقي عند خيمة الصقور بعد الموكب.",
          ),
        },
      ],
    },
    faq: [
      {
        question: words("Where do I collect my prize?", "أين أستلم جائزتي؟"),
        answer: words(
          "Go to the Prize desk (pin 2 on the map) within an hour of reserving. Tap Collect when you reach the guide.",
          "توجّه إلى مكتب الجوائز (رقم 2 على الخريطة) خلال ساعة من الحجز. اضغط على زر الاستلام عند وصولك إلى المرشد.",
        ),
      },
      {
        question: words("How can I join the workshop?", "كيف أشارك في الورشة؟"),
        answer: words(
          "Reserve a free seat in the agenda. Show your QR code at the craft pavilion.",
          "احجز مقعدًا مجانيًا من جدول الفعالية، ثم اعرض رمزك عند جناح الحرف.",
        ),
      },
    ],
  },
};

const quests = [
  {
    type: "enter_code",
    title: words("The lantern password", "كلمة سر الفانوس"),
    description: words(
      "At the entrance, the sign reads “Guide Lights Over Wadi”. Enter the first letter of each word.",
      "كُتب على لافتة المدخل «Guide Lights Over Wadi». أدخل الحرف الأول من كل كلمة بالإنجليزية.",
    ),
    points: 50,
    config: { code: "GLOW", hint: words("The lantern reads GLOW", "على الفانوس كلمة GLOW") },
  },
  {
    type: "vote",
    title: words("Choose a sky color", "اختر لون السماء"),
    description: words("Pick a color for the lantern parade.", "اختر لونًا لموكب الفوانيس."),
    points: 15,
    config: {
      options: [
        choice("gold", "Honey gold", "ذهبي"),
        choice("teal", "Turquoise", "فيروزي"),
        choice("ruby", "Ruby red", "ياقوتي"),
      ],
    },
  },
  {
    type: "game",
    title: words("Souk memory match", "ذاكرة السوق"),
    description: words(
      "Turn over the cards and find each pair.",
      "اقلب البطاقات واعثر على كل زوج متطابق.",
    ),
    points: 35,
    config: { game: "memory_match", level: "easy", attempts: null, cooldownMinutes: 1 },
  },
  {
    type: "quiz",
    title: words("Navigate by starlight", "اهتدِ بالنجوم"),
    description: words("Two questions under the night sky.", "سؤالان تحت سماء الليل."),
    points: 20,
    config: {
      timerSeconds: 30,
      questions: [
        {
          id: "q1",
          text: words("Which way does the sun set?", "في أي اتجاه تغرب الشمس؟"),
          choices: [choice("a", "East", "الشرق"), choice("b", "West", "الغرب")],
          right: "b",
        },
        {
          id: "q2",
          text: words("What lights the Moon?", "ما الذي يضيء القمر؟"),
          choices: [choice("a", "The Sun", "الشمس"), choice("b", "Lanterns", "الفوانيس")],
          right: "a",
        },
      ],
    },
  },
  {
    type: "submission",
    title: words("A wish for the oasis", "أمنية للواحة"),
    description: words(
      "Leave a wish for the next traveler. The team will review it.",
      "اكتب أمنية للمسافر التالي ليراجعها الفريق.",
    ),
    points: 30,
    config: { accepts: ["text"], autoApprove: false, resubmit: true },
  },
  {
    type: "scan_qr",
    title: words("Visit the falcon tent", "زُر خيمة الصقور"),
    description: words(
      "Scan the tent sign or show your QR to the guide.",
      "امسح رمز الخيمة أو اعرض رمزك على المرشد.",
    ),
    points: 25,
    config: {},
  },
];

async function seedEvent(db: Client) {
  const owner = await createStaff(db, { email: "owner@lantern.test" });
  const editor = await createStaff(db, { email: "editor@lantern.test" });
  const admin = await createStaff(db, { email: "admin@lantern.test", admin: true });
  const org = await db.query<{ id: string }>(
    `SELECT insert_organizer($1, 'Najd Lantern Society', 'najd-lantern',
          (SELECT version FROM legal_in_force_rows() WHERE document = 'organizer_terms'),
          (SELECT version FROM legal_in_force_rows() WHERE document = 'organizer_dpa'),
          (SELECT version FROM legal_in_force_rows() WHERE document = 'organizer_content_rules'),
          gen_random_uuid()) AS id`,
    [owner],
  );
  const orgId = org.rows[0]!.id;
  await db.query(
    "INSERT INTO organizer_member (organizer_id, staff_user_id, role) VALUES ($1, $2, 'editor')",
    [orgId, editor],
  );
  const event = await db.query<{ id: string }>(
    `INSERT INTO event (organizer_id, join_code, name_en, name_ar, venue_en, venue_ar, status, starts_at, ends_at,
                        activated_at, activated_by, shop_rules_en, shop_rules_ar, pickup_minutes,
                        desk_location_en, desk_location_ar, config, rules_en, rules_ar)
     VALUES ($1, 'LANTERN', 'Riyadh Lantern Trail', 'درب الفوانيس بالرياض', 'Wadi Hanifah, Riyadh', 'وادي حنيفة، الرياض',
             'live', now() - interval '2 hours', now() + interval '14 days', now(), $2,
             'Collect at the Prize desk (pin 2 on the map) within one hour.', 'استلم جائزتك من مكتب الجوائز (رقم 2 على الخريطة) خلال ساعة.', 60,
             'Prize desk', 'مكتب الجوائز', $3,
             'Play each quest once. The quiz awards 20 points per correct answer. A guide reviews each wish before points are added. Spending points keeps your score intact. Collect reserved prizes at the Prize desk (pin 2 on the map) within one hour.',
             'يمكنك إنجاز كل مهمة مرة واحدة. تكسب 20 نقطة لكل إجابة صحيحة في الاختبار. يراجع المرشد أمنيتك قبل إضافة النقاط. يبقى مجموع نقاطك في الترتيب كما هو عند استبدالها. استلم جائزتك من مكتب الجوائز (رقم 2 على الخريطة) خلال ساعة من الحجز.')
     RETURNING id`,
    [orgId, admin, { layout: trailLayout }],
  );
  const eventId = event.rows[0]!.id;
  await db.query("SELECT ensure_rehearsal_wiped($1)", [eventId]);
  await db.query(
    "INSERT INTO event_entitlement (event_id, organizer_id, feature) VALUES ($1, $2, 'bigScreen')",
    [eventId, orgId],
  );
  return { orgId, eventId, owner };
}

type TrailEvent = Awaited<ReturnType<typeof seedEvent>>;

async function seedAgenda(db: Client, { orgId, eventId, owner }: TrailEvent) {
  // The next full evening in Riyadh leaves time to try registration before the workshop.
  await db.query(
    `WITH evening AS (
       SELECT (date_trunc('day', now() AT TIME ZONE timezone) + interval '1 day 18 hours')
                  AT TIME ZONE timezone AS start FROM event WHERE id = $2
     )
     INSERT INTO event_session (organizer_id, event_id, created_by, kind, access, seats, starts_at, ends_at,
                                title_en, title_ar, description_en, description_ar, place_en, place_ar)
     SELECT $1, $2, $3, s.kind, s.access, s.seats, e.start + s.begins, e.start + s.ends,
            s.title_en, s.title_ar, s.description_en, s.description_ar, s.place_en, s.place_ar
     FROM evening e CROSS JOIN (VALUES
       ('workshop', 'registration', 16, interval '0 minutes', interval '45 minutes',
        'Fold a paper lantern', 'اصنع فانوسًا ورقيًا',
        'Fold and decorate a lantern to carry in the parade.', 'اطوِ الورق وزيّن فانوسك لتحمله في الموكب.',
        'Craft pavilion', 'جناح الحرف'),
       ('activity', 'open', NULL, interval '1 hour', interval '1 hour 30 minutes',
        'Lantern parade', 'موكب الفوانيس',
        'Meet at the gate and walk to the falcon tent.', 'نلتقي عند البوابة ونسير إلى خيمة الصقور.',
        'Lantern gate', 'بوابة الفوانيس'),
       ('talk', 'open', NULL, interval '2 hours', interval '2 hours 30 minutes',
        'Stars over the wadi', 'نجوم فوق الوادي',
        'Learn how travelers find north from the stars.', 'تعرّف على طريقة تحديد الشمال بالنجوم.',
        'Sky deck', 'شرفة النجوم')
     ) s(kind, access, seats, begins, ends, title_en, title_ar, description_en, description_ar, place_en, place_ar)`,
    [orgId, eventId, owner],
  );
}

async function seedMap(db: Client, { orgId, eventId, owner }: TrailEvent) {
  const map = await db.query<{ id: string }>(
    `INSERT INTO event_map (organizer_id, event_id, created_by, name_en, name_ar, position)
     VALUES ($1, $2, $3, 'Wadi Hanifah night market', 'سوق وادي حنيفة الليلي', 1) RETURNING id`,
    [orgId, eventId, owner],
  );
  const params = [orgId, eventId, owner, map.rows[0]!.id];
  await db.query(
    `INSERT INTO map_pin (organizer_id, event_id, created_by, map_id, kind, amenity, x, y,
                          name_en, name_ar, details_en, details_ar, created_at)
     VALUES ($1, $2, $3, $4, 'section', NULL, 160, 800, 'Lantern gate', 'بوابة الفوانيس',
             'The parade starts here at 19:00. Look for the gate lantern to find the password.',
             'ينطلق الموكب من هنا الساعة 19:00. ابحث عن كلمة السر على فانوس البوابة.', now()),
            ($1, $2, $3, $4, 'booth', NULL, 440, 820, 'Prize desk', 'مكتب الجوائز',
             'Bring your reservation to the guide within an hour. Tap Collect at the desk.',
             'اعرض حجزك على المرشد خلال ساعة. اضغط على زر الاستلام عند المكتب.', now() + interval '1 microsecond'),
            ($1, $2, $3, $4, 'section', NULL, 185, 225, 'Craft pavilion', 'جناح الحرف',
             'Fold a paper lantern for the parade. Reserve a free workshop seat in the agenda.',
             'اصنع فانوسًا ورقيًا للموكب. احجز مقعدًا مجانيًا في الورشة من الجدول.', now() + interval '2 microseconds'),
            ($1, $2, $3, $4, 'amenity', 'food', 530, 475, 'Coffee stall', 'ركن القهوة',
             'Enjoy cardamom coffee here. Collect all reserved prizes at the Prize desk (pin 2).',
             'استمتع بالقهوة بالهيل هنا. استلم الجوائز المحجوزة من مكتب الجوائز (رقم 2).', now() + interval '3 microseconds'),
            ($1, $2, $3, $4, 'section', NULL, 790, 180, 'Sky deck', 'شرفة النجوم',
             'Join the evening talk here to learn how travelers use the stars to find north.',
             'احضر اللقاء المسائي هنا لتتعلّم كيف يحدّد المسافرون اتجاه الشمال بالنجوم.', now() + interval '4 microseconds')`,
    params,
  );
  // Refer to the actual quests. Their pins reflect the member's progress and last scan.
  await db.query(
    `INSERT INTO map_pin (organizer_id, event_id, created_by, map_id, kind, x, y, quest_id, created_at)
     SELECT $1, $2, $3, $4, 'quest', p.x, p.y, q.id, now() + q.position * interval '1 microsecond' FROM quest q
     JOIN (VALUES ('enter_code', 215, 535), ('scan_qr', 820, 650)) p(kind, x, y) ON q.type = p.kind
     WHERE q.event_id = $2`,
    params,
  );
}

async function seedTrail(db: Client, eventId: string) {
  await db.query(
    "UPDATE category SET name_en = 'The night market', name_ar = 'السوق الليلي' WHERE event_id = $1",
    [eventId],
  );
  for (const [position, quest] of quests.entries()) {
    await db.query(
      `INSERT INTO quest (event_id, category_id, type, title_en, title_ar, description_en, description_ar,
          points, position, type_config, verification)
       SELECT $1, id, $2, $3, $4, $5, $6, $7, $8, $9, $10 FROM category WHERE event_id = $1`,
      [
        eventId,
        quest.type,
        quest.title.en,
        quest.title.ar,
        quest.description.en,
        quest.description.ar,
        quest.points,
        position,
        quest.config,
        quest.type === "scan_qr" ? ["quest_qr", "my_qr"] : [],
      ],
    );
  }
  await db.query(
    `INSERT INTO reward (event_id, kind, name_en, name_ar, price, stock_total, position, section, tag_limited, per_player_limit)
     VALUES ($1, 'item', 'Brass lantern pin', 'دبوس فانوس نحاسي', 40, 30, 0, 'featured', false,1),
            ($1, 'item', 'Cardamom coffee', 'قهوة بالهيل', 25, 50, 1, 'food', false,1),
            ($1, 'experience', 'Stargazing tour', 'جولة لرصد النجوم', 100, 8, 2, 'experiences', true,1)`,
    [eventId],
  );
}

async function seedCrew(db: Client, { orgId, eventId, owner }: TrailEvent) {
  await db.query(
    `WITH people AS (
       INSERT INTO player (username, avatar, birth_year)
       VALUES ('Noura', 'fox', 1996), ('Fahad', 'falcon', 1995) RETURNING id, username
     )
     INSERT INTO player_contact (player_id, email)
       SELECT id, CASE username WHEN 'Noura' THEN 'player@lantern.test' ELSE 'operator@lantern.test' END FROM people`,
  );
  await db.query(
    `INSERT INTO player_acceptance (player_id, document, version, method)
       SELECT p.id, f.document, f.version, 'sign_in' FROM player p CROSS JOIN legal_in_force_rows() f
       WHERE p.username IN ('Noura', 'Fahad') AND f.document IN ('terms_of_use', 'privacy_policy')`,
  );
  await db.query(
    `INSERT INTO staff_assignment (organizer_id, event_id, player_id)
     SELECT $1, $2, id FROM player WHERE username = 'Fahad'`,
    [orgId, eventId],
  );
  // Like the store-review demo, each synthetic player's starting award is a real ledger entry.
  await db.query(
    `WITH guests AS (
       INSERT INTO player (username, avatar, birth_year) VALUES
         ('Rakan', 'owl', 1990), ('Lama', 'camel', 1998), ('Saud', 'fox', 1995), ('Hessa', 'lantern', 1999)
       RETURNING id, username
     ), joined AS (
       INSERT INTO enrollment (organizer_id, event_id, player_id, joined_via)
       SELECT $1, $2, id, 'code' FROM guests RETURNING id, player_id
     )
     INSERT INTO ledger_entry (organizer_id, event_id, enrollment_id, kind, score_delta, balance_delta, actor, staff_user_id)
     SELECT $1, $2, j.id, 'award', a.score, a.score, 'staff', $3 FROM joined j JOIN guests g ON j.player_id = g.id
       JOIN (VALUES ('Lama', 95), ('Rakan', 60), ('Saud', 40), ('Hessa', 15)) AS a(name, score) ON a.name = g.username`,
    [orgId, eventId, owner],
  );
}

async function seedFestival(db: Client, { orgId, eventId, owner }: TrailEvent) {
  await db.query(
    `WITH booth AS (
       INSERT INTO sponsor (organizer_id,event_id,name_en,name_ar,tier,booth,created_by)
       VALUES ($1,$2,'Sands Observatory','مرصد الرمال','partner','S12',$3) RETURNING id
     )
     INSERT INTO sponsor_tag (organizer_id,event_id,sponsor_id,kind,quest_id,created_by)
       SELECT $1,$2,b.id,'quest',q.id,$3 FROM booth b,quest q WHERE q.event_id=$2 AND q.type='quiz'`,
    [orgId, eventId, owner],
  );
  // A past bulletin in a disposable event. No outbox, contacts or pending delivery jobs.
  await db.query(
    `INSERT INTO announcement (organizer_id,event_id,created_by,title_en,title_ar,body_en,body_ar,push_body_en,push_body_ar,
                                status,send_at,sent_at,press,notice_id)
     VALUES ($1,$2,$3,'Meet at the lantern gate','موعدنا عند بوابة الفوانيس',
             'The parade starts at 7 pm. Bring your paper lantern.','يبدأ الموكب الساعة السابعة مساءً. أحضر فانوسك الورقي.',
             'Meet at the lantern gate','موعدنا عند بوابة الفوانيس','sent',now(),now(),
             encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex'),-1)`,
    [orgId, eventId, owner],
  );
}

export async function seedExpedition(db: Client) {
  const event = await seedEvent(db);
  await seedTrail(db, event.eventId);
  await seedAgenda(db, event);
  await seedMap(db, event);
  await seedCrew(db, event);
  await seedFestival(db, event);
  return { orgId: event.orgId, eventId: event.eventId };
}
