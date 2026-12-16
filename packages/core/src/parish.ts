/** Everything specific to this parish. A fork for another parish starts here. */
export const parish = {
  name: "RCCG City of David",
  logoText: "CoD",
  timezone: "Africa/Lagos",
  workerCodePrefix: "COD",
  /** Default late cutoff for Sunday services: late after this local time. */
  sundayLateAfter: "07:30",
  headPastorName: "Pastor AO Agbolade Okenla",
  departments: [
    "Sunday School",
    "Choir",
    "Usher",
    "Evangelism",
    "Counselling",
    "Prayer",
    "Sanitation",
    "Media",
    "Drama",
    "Protocol",
    "Welfare",
    "Foyer",
  ],
} as const;

export const formatWorkerCode = (n: number) =>
  `${parish.workerCodePrefix}-${String(n).padStart(4, "0")}`;
