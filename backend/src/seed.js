import bcrypt from "bcryptjs";
import { pool, transaction, logEvent } from "./db.js";
if (process.env.NODE_ENV === "production")
  throw new Error("Demo seeds are for local development");
try {
  const password = await bcrypt.hash("CerTrackDemo12!", 12);
  await transaction(async (db) => {
    await db.query(
      "INSERT INTO institutes(name) VALUES('Northbridge Institute') ON CONFLICT DO NOTHING",
    );
    for (const [role, name, alias] of [
      ["student", "Asha Rao"],
      ["teacher", "Mira Shah"],
      ["teacher", "Isha Sen", "hod"],
      ["teacher", "Nikhil Roy", "science"],
      ["admin", "Dev Kumar"],
    ]) {
      const { rows } = await db.query(
        "INSERT INTO users(role,email,name,password_hash,email_verified) VALUES($1,$2,$3,$4,true) ON CONFLICT DO NOTHING RETURNING id",
        [role, (alias || role) + "@certrack.demo", name, password],
      );
      if (!rows.length) continue;
      const id = rows[0].id;
      await logEvent(db, id, "signup");
      if (role === "student" || role === "teacher") {
        const table =
          role === "student" ? "student_profiles" : "teacher_profiles";
        await db.query(
          "INSERT INTO " + table + "(user_id,details) VALUES($1,$2)",
          [id, { institute: "Northbridge Institute" }],
        );
      }
    }
    await db.query(
      "UPDATE teacher_profiles t SET department=CASE WHEN u.email='science@certrack.demo' THEN 'Science' ELSE 'Engineering' END,is_hod=u.email='hod@certrack.demo' FROM users u WHERE t.user_id=u.id AND t.department='' AND u.email IN ('teacher@certrack.demo','science@certrack.demo','hod@certrack.demo')",
    );
    const {
      rows: [s],
    } = await db.query(
      "SELECT id FROM users WHERE email='student@certrack.demo' AND role='student'",
    );
    if (s) {
      await db.query(
        "UPDATE student_profiles SET department='Engineering' WHERE user_id=$1 AND department=''",
        [s.id],
      );
      await db.query(
        "INSERT INTO certificates(user_id,name,organization,tags,issue_date,expiry_date) SELECT $1,'Programming foundations','Northbridge Institute',ARRAY['programming','git'],current_date-30,current_date+7 WHERE NOT EXISTS(SELECT 1 FROM certificates WHERE user_id=$1 AND name='Programming foundations')",
        [s.id],
      );
      await db.query(
        "INSERT INTO leave_requests(user_id,event_name,type,start_date,end_date,flags) SELECT $1,'Engineering design sprint','Workshop',current_date+2,current_date+10,ARRAY['Longer than seven days'] WHERE NOT EXISTS(SELECT 1 FROM leave_requests WHERE user_id=$1 AND event_name='Engineering design sprint')",
        [s.id],
      );
    }
  });
} finally {
  await pool.end();
}
