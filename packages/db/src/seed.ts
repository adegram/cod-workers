/**
 * Development data: made-up people with placeholder phone numbers.
 * Wipes workers and attendance first, so it only runs against a local database.
 */
import { formatWorkerCode, parish, type Role, type UserStatus } from "@cod/core";
import { eq, sql } from "drizzle-orm";
import { withDb } from "./cli.ts";
import { departments, users } from "./index.ts";
import { setUpParish } from "./setup.ts";

const host = new URL(process.env.DATABASE_URL ?? "postgres://unset").hostname;
if (process.env.NODE_ENV === "production" || !["localhost", "127.0.0.1"].includes(host)) {
  throw new Error("The seed wipes data and only runs against a local database.");
}

type Dept = (typeof parish.departments)[number];
type Sample = {
  name: string;
  dept: Dept;
  position?: string;
  code?: number;
  role?: Role;
  status?: UserStatus;
  hod?: boolean;
  other?: string;
};

// Names and IDs come from the designs where those show them.
const people: Sample[] = [
  { name: "Segun Alabi", dept: "Choir", position: "Choirmaster", hod: true },
  { name: "Folake Adeyemi", dept: "Choir", position: "Soprano lead", code: 214 },
  { name: "Ngozi Umeh", dept: "Choir", position: "Alto" },
  { name: "Joshua Olatunji", dept: "Choir", position: "Tenor" },
  { name: "Esther Olamide", dept: "Choir", position: "Alto" },
  { name: "David Ikenna", dept: "Choir", position: "Bass" },
  { name: "Ruth Akande", dept: "Choir", position: "Soprano" },
  { name: "Peter Odu", dept: "Choir", position: "Keyboard" },
  { name: "Ronke Ayodele", dept: "Usher", hod: true, role: "usher" },
  { name: "Blessing Okafor", dept: "Usher", code: 153, role: "usher" },
  { name: "Emmanuel Adewale", dept: "Usher", code: 301, role: "usher" },
  { name: "Ifeanyi Obi", dept: "Prayer", hod: true },
  { name: "Grace Etim", dept: "Prayer" },
  { name: "Mercy Agbaje", dept: "Prayer" },
  { name: "Bukola Martins", dept: "Sunday School", hod: true },
  { name: "Kemi Adebanjo", dept: "Sunday School", position: "Teacher", code: 244 },
  { name: "Chiamaka Eze", dept: "Sunday School", position: "Teacher", code: 266 },
  { name: "Samuel Ojo", dept: "Sunday School" },
  { name: "Yemi Coker", dept: "Sanitation", hod: true },
  { name: "Adebayo Ogunleye", dept: "Sanitation", code: 112 },
  { name: "Kunle Bamidele", dept: "Sanitation" },
  { name: "Amaka Ibe", dept: "Evangelism", hod: true },
  { name: "Tobi Salami", dept: "Evangelism" },
  { name: "Halima Yusuf", dept: "Evangelism" },
  { name: "Dele Hassan", dept: "Protocol", hod: true },
  { name: "Tunde Bakare", dept: "Protocol", code: 31 },
  { name: "Ife Balogun", dept: "Protocol" },
  { name: "Kayode Ade", dept: "Media", hod: true, role: "admin" },
  { name: "Emeka Nwosu", dept: "Media", position: "Camera", code: 87 },
  { name: "Zainab Lawal", dept: "Media", position: "Sound" },
  { name: "Funmi Oke", dept: "Counselling", hod: true },
  { name: "Daniel Essien", dept: "Counselling" },
  { name: "Chidi Nnamdi", dept: "Drama", hod: true },
  { name: "Bisi Afolabi", dept: "Drama" },
  { name: "Musa Danjuma", dept: "Welfare", hod: true },
  { name: "Uche Madu", dept: "Welfare" },
  { name: "Lola Bankole", dept: "Foyer" },
  { name: "Victor Amadi", dept: "Foyer", status: "inactive" },
  { name: "Sade Ojo", dept: "Choir", position: "Alto", status: "pending" },
  { name: "Henry Uzor", dept: "Foyer", status: "pending" },
  { name: "Tola Briggs", dept: "Foyer", status: "pending", other: "Car park" },
];

/** +234 700 000 XXXX: not used for real people here, and SMS is never sent in development. */
const samplePhone = (n: number) => `+234700000${String(n).padStart(4, "0")}`;

await withDb(async (db) => {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`truncate follow_ups, excuses, attendance, services, otp_codes, verifications, accounts, sessions, users, departments cascade`,
    );
    await tx.execute(sql`alter sequence worker_code_seq restart with 1`);
    await setUpParish(tx, { phone: samplePhone(1) });

    const ids = new Map((await tx.select().from(departments)).map((d) => [d.name, d.id]));
    const taken = new Set([1, ...people.flatMap((p) => p.code ?? [])]);
    let next = 2;
    const freeCode = () => {
      while (taken.has(next)) next++;
      taken.add(next);
      return next;
    };

    for (const [i, p] of people.entries()) {
      const status = p.status ?? "active";
      const [user] = await tx
        .insert(users)
        .values({
          name: p.name,
          phoneNumber: samplePhone(i + 2),
          email: `${p.name.toLowerCase().replace(" ", ".")}@example.com`,
          departmentId: p.other ? null : ids.get(p.dept)!,
          otherDepartment: p.other,
          position: p.position,
          role: p.role ?? "worker",
          status,
          workerCode: status === "pending" ? null : formatWorkerCode(p.code ?? freeCode()),
          consentedAt: new Date(),
          approvedAt: status === "pending" ? null : new Date(),
          deactivatedAt: status === "inactive" ? new Date() : null,
        })
        .returning({ id: users.id });
      if (p.hod) {
        await tx
          .update(departments)
          .set({ hodUserId: user!.id })
          .where(eq(departments.id, ids.get(p.dept)!));
      }
    }
    await tx.execute(sql`select setval('worker_code_seq', ${Math.max(...taken)})`);
  });

  const rows = await db
    .select({ name: users.name, phone: users.phoneNumber, role: users.role, status: users.status })
    .from(users);
  const show = [
    parish.headPastorName,
    "Kayode Ade",
    "Segun Alabi",
    "Blessing Okafor",
    "Folake Adeyemi",
    "Sade Ojo",
  ];
  console.log(`Seeded ${rows.length} people. Sign in with any of these:`);
  console.table(rows.filter((r) => show.includes(r.name)));
});
