export const roles = [
  {
    id: "student",
    label: "Student",
    description: "Balancing classes, exams, and everyday life.",
  },
  {
    id: "professional",
    label: "Working Professional",
    description: "Navigating work, deadlines, and rest.",
  },
  {
    id: "general",
    label: "General",
    description: "Looking for small daily check-ins and company.",
  },
  {
    id: "specialist",
    label: "Specialist",
    description: "Share reusable guidance and host circles as a Guide.",
  },
];

export const roleIds = roles.map((r) => r.id);

export const specialistSuggestions = [
  "Psychiatrist",
  "Doctor",
  "Therapist",
  "Counselor",
  "Fitness/Wellness Trainer",
];

export const roomTags = [
  "Exam Pressure",
  "Overthinking",
  "Low Energy",
  "Sleep",
  "Homesick",
  "Work Stress",
  "Study Focus",
  "Quiet Company",
];

export const supportResources = [
  {
    id: "telemanas",
    title: "Tele-MANAS (24×7 India Helpline)",
    detail: "Free, confidential mental health support — call 14416 or 1-800-891-4416.",
    url: "tel:14416",
    webUrl: "https://telemanas.mohfw.gov.in",
  },
  {
    id: "campus",
    title: "Campus Counseling Center",
    detail: "Check your student portal or wellness office to book a private session on campus.",
    url: null,
    webUrl: null,
  },
];
