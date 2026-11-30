import type { Store, Owned } from "../demo";
import type { Fields, Role, User } from "../data";
export const demoKey = "certrack.demo.v2";
const instituteNames = [
  "Northbridge Institute",
  "Lakeview College",
  "Crestwood University",
];
const courses = [
  ["CS50x", "Harvard University", "Programming", "https://cs50.harvard.edu/x/"],
  [
    "Learn web development",
    "MDN",
    "Web development",
    "https://developer.mozilla.org/en-US/docs/Learn_web_development",
  ],
  [
    "Machine Learning Crash Course",
    "Google",
    "Data science",
    "https://developers.google.com/machine-learning/crash-course",
  ],
  [
    "Intro to SQL",
    "Kaggle",
    "Data science",
    "https://www.kaggle.com/learn/intro-to-sql",
  ],
  [
    "Responsive Web Design",
    "freeCodeCamp",
    "Web development",
    "https://www.freecodecamp.org/learn/",
  ],
  [
    "Git foundations",
    "GitHub Skills",
    "Programming",
    "https://skills.github.com/",
  ],
  [
    "Python basics",
    "Python Software Foundation",
    "Programming",
    "https://docs.python.org/3/tutorial/",
  ],
  [
    "Accessibility fundamentals",
    "W3C",
    "Web development",
    "https://www.w3.org/WAI/fundamentals/",
  ],
  [
    "Campus Code Sprint",
    "Northbridge Institute",
    "Programming",
    "https://codeforces.com/contests",
  ],
  [
    "Data Discovery Challenge",
    "Lakeview College",
    "Data science",
    "https://www.kaggle.com/competitions",
  ],
  [
    "Algorithm Open",
    "Crestwood University",
    "Programming",
    "https://atcoder.jp/contests/",
  ],
  [
    "Interface Design Jam",
    "Northbridge Institute",
    "Web development",
    "https://devpost.com/hackathons",
  ],
  [
    "Student Coding Cup",
    "Lakeview College",
    "Programming",
    "https://www.codechef.com/contests",
  ],
  [
    "Analytics Showcase",
    "Crestwood University",
    "Data science",
    "https://www.kaggle.com/competitions",
  ],
];
export function seedDemo(): Store {
  const today = new Date(),
    uid = () => crypto.randomUUID(),
    date = (offset: number) =>
      new Date(
        Date.UTC(
          today.getUTCFullYear(),
          today.getUTCMonth(),
          today.getUTCDate() + offset,
        ),
      )
        .toISOString()
        .slice(0, 10),
    at = (d: number) => date(d) + "T08:00:00Z";
  const names = [
    "Asha Rao",
    "Kabir Sen",
    "Diya Nair",
    "Neel Shah",
    "Ananya Das",
    "Vihaan Roy",
    "Tara Bose",
    "Ishan Dev",
    "Maya Paul",
    "Arjun Iyer",
    "Sara Ali",
    "Reva Jain",
    "Aman Gill",
    "Leela Joshi",
    "Ravi Menon",
    "Dr. Meera Iyer",
    "Isha Sen",
    "Nikhil Roy",
    "Uma Patel",
    "Gita Sethi",
    "Kiran Rao",
    "Nina Paul",
    "Anil Shah",
    "Mohan Das",
    "Neha Roy",
    "Mira Dev",
    "Nisha Gill",
    "Shiv Jain",
    "Ria Bose",
    "Rohan Shah",
  ];
  const users: User[] = names.map((name, i) => {
    const role: Role = i < 15 ? "student" : i === 29 ? "admin" : "teacher";
    const alias =
      i === 0
        ? "student"
        : i === 15
          ? "teacher"
          : i === 16
            ? "hod"
            : i === 17
              ? "science"
              : i === 29
                ? "admin"
                : "member" + i;
    return {
      id: "demo-" + (i + 1),
      name,
      role,
      email: alias + "@certrack.demo",
      is_hod: i === 15,
      is_active: true,
      email_verified: true,
    };
  });
  const profiles: Record<string, Fields> = {};
  users.forEach((u, i) => {
    profiles[u.id] = {
      name: u.name,
      institute:
        instituteNames[i < 8 || i === 15 || i === 16 ? 0 : 1 + (i % 2)],
      department: i < 8 || i === 15 || i === 16 ? "Engineering" : "Science",
      branch: i < 8 ? "CSE" : "Applied science",
      degree: "B.E.",
      roll_number: "NB-" + (24001 + i),
      phone: "+91 00000 00000",
    };
    if (u.role === "teacher")
      Object.assign(profiles[u.id], {
        designation: i === 15 ? "Head of department" : "Lecturer",
        employee_id: "FAC-" + i,
      });
  });
  Object.assign(profiles[users[0].id], {
    college: instituteNames[0],
    graduation_year: String(today.getFullYear() + 1),
    cgpa: "8.7",
    linkedin: "https://www.linkedin.com/",
    github: "https://github.com/",
    skills: "Python, SQL, Git, JavaScript",
    bio: "Computer science student interested in accessible web applications and campus hackathons.",
    city: "Bengaluru",
    state: "Karnataka",
    gender: "Woman",
    date_of_birth: "2005-04-12",
    address: "Northbridge student residence",
  });
  const certs = [
    ["Cloud foundations", "AWS Academy", "cloud"],
    ["Responsive web design", "freeCodeCamp", "CSS"],
    ["Data analysis with Python", "Kaggle", "Python"],
    ["SQL fundamentals", "Northbridge Institute", "SQL"],
    ["Accessible interfaces", "W3C", "Accessibility"],
    ["Version control", "GitHub Skills", "Git"],
  ];
  const certificates: Owned[] = Array.from({ length: 20 }, (_, i) => {
    const [name, organization, tag] = certs[i % 6];
    return {
      id: uid(),
      user_id: users[i < 6 ? 0 : 1 + ((i - 6) % 14)].id,
      name,
      organization,
      tags: [tag, i % 2 ? "Web" : "Engineering"],
      issue_date: date(-35 - i * 9),
      expiry_date:
        i === 0
          ? date(20)
          : i === 1
            ? date(-10)
            : i % 3 === 2
              ? ""
              : date(180 + i),
      verify_code: uid(),
      is_public: i % 2 === 0,
      created_at: at(-35 - i * 9),
    };
  });
  const events = [
    "Robotics open house",
    "Regional coding cup",
    "Design systems workshop",
    "Student research summit",
    "Campus innovation day",
    "Engineering forum",
    "Data discovery challenge",
    "Intercollege hackathon",
  ];
  const requests: Owned[] = Array.from({ length: 25 }, (_, i) => {
    const owner = i < 5 ? 0 : i < 8 ? i - 4 : i < 13 ? i : (i % 14) + 1;
    const status =
      i < 5
        ? ["approved", "approved", "pending", "rejected", "withdrawn"][i]
        : i < 13
          ? "pending"
          : i % 4 === 0
            ? "rejected"
            : "approved";
    let start = date(i < 2 ? -8 + i * 3 : i < 13 ? 2 + (i % 3) : (i % 6) - 3),
      end = start;
    if (i === 6 || i === 15) {
      start = date(0);
      end = start;
    }
    if (i < 2) {
      const day = Math.max(1, Math.min(24, today.getUTCDate() - 7)) + i * 2;
      start = date(day - today.getUTCDate());
      end = date(day - today.getUTCDate() + 1);
    }
    return {
      id: uid(),
      user_id: users[owner].id,
      event_name: events[i % 8],
      type: ["Workshop", "Competition", "Hackathon"][i % 3],
      status,
      start_date: start,
      end_date: end,
      created_at: at(i < 6 ? 0 : -(i - 5)),
      decided_at: ["approved", "rejected"].includes(status)
        ? at(i < 6 ? 0 : -(i - 6))
        : undefined,
      approver: ["approved", "rejected"].includes(status)
        ? users[16].name
        : undefined,
      remark:
        status === "rejected"
          ? "Please attach the institute invitation before resubmitting."
          : status === "approved"
            ? "Attendance confirmed."
            : "",
      ...(status === "pending"
        ? {
            file_url: "/demo-files/sample",
            file_name: "Event invitation.svg",
            file_type: "image/svg+xml",
          }
        : {}),
      flags: i === 6 ? ["Overlaps another request"] : [],
      notes: "Representing the student team at " + events[i % 8] + ".",
      mail_sent: status === "approved" && i % 2 === 0,
    };
  });
  const feed = courses.map(([title, source, topic, link], i) => ({
    id: uid(),
    title,
    source,
    topic,
    link,
    type: i < 8 ? "Course" : "Contest",
    deadline: i < 8 ? "" : date(6 + (i - 8) * 3),
  }));
  const activity: Store["events"] = [];
  for (let d = 29; d >= 0; d--)
    for (const [j, kind] of [
      "signup",
      "login",
      "request_created",
      "certificate_added",
    ].entries())
      for (let n = 0; n < 1 + ((d * 3 + j) % 5); n++)
        activity.push({
          kind,
          user_id: users[(d + n + j) % 30].id,
          at: at(-d),
        });
  for (let months = 1; months <= 5; months++) {
    const month = new Date(
      Date.UTC(today.getUTCFullYear(), today.getUTCMonth() - months, 1),
    ).toISOString();
    for (let n = 0; n < 12 - months; n++)
      activity.push({ kind: "signup", user_id: users[n].id, at: month });
  }
  const notices = [
    "Cloud foundations expires in 20 days",
    "Robotics open house approved",
    "Regional coding cup approved",
    "Research summit needs a new invitation",
  ].map((title, i) => ({
    id: uid(),
    title,
    body:
      i === 0
        ? "Review your credential."
        : "View the decision in your request timeline.",
    user_id: users[0].id,
    link: i === 0 ? "/student/certificates" : "/student/requests",
    created_at: at(-i),
    read_at: i ? "read" : "",
  }));
  return {
    users,
    profiles,
    certificates,
    requests,
    notices,
    events: activity,
    feed,
    institutes: instituteNames.map((name) => ({
      id: uid(),
      name,
      day_limit: 10,
    })),
    deleted: [
      {
        kind: "certificate",
        row: {
          id: uid(),
          name: "Archived orientation badge",
          user_id: users[2].id,
        },
      },
    ],
  };
}
