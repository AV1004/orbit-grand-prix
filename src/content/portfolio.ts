/**
 * Single source of truth for every word on the site AND the resume PDF:
 * the 3D world's panels, the 2D "Recruiter mode" and scripts/resume all
 * render from this file.
 *
 * Sources (extracted 2026-12-14, nothing invented):
 *   [site]    github.com/AV1004/ValayTechSphere (old portfolio)
 *   [resume]  old Valay_Andhariya_Resume.pdf (2025)
 *   [gh]      github.com/AV1004 repo descriptions + package.json dependencies
 *   [commits] Valay's own commits in the work repos (fetched 2026-12-14)
 *   [code]    integrations found in the work codebases
 *   [chat]    Valay's messages in the Phase 1 conversation
 *
 * Rules:
 *   - Any value starting with "TODO:" is missing info. A build check fails
 *     if one is left.
 *   - NO client or product names, ever. Describe work by industry and stack.
 *     Third-party platforms we integrated with (Stedi, Square, QuickBooks…)
 *     are fine to name. [chat]
 */

export type Todo = `TODO: ${string}`;

export interface Experience {
  company: string;
  role: string;
  /** Optional: left out where no single place applies (freelance). */
  location?: string;
  start: string;
  end: string;
  /** Industry sub-groups make long roles scannable. No client names. */
  groups: {
    label?: string;
    highlights: string[];
    /** The same work in two or three short lines, for the board that rises when you tap the building on Career Spire. */
    board: string[];
  }[];
  stack: string[];
}

export interface Project {
  id: string;
  title: string;
  /** One-liner for cards and moon labels. */
  tagline: string;
  description: string;
  /** Industry label for client work, e.g. "Healthcare". */
  industry?: string;
  /** What Valay personally built, for client work. */
  myRole?: string;
  tech: string[];
  /** Third-party services integrated. */
  integrations?: string[];
  live?: string;
  github?: string;
  /** Paths under /public. Client work has no screenshots (they would reveal names). */
  images: string[];
  /** Featured projects get a moon. The rest live in the "More projects" list. */
  featured: boolean;
  kind: 'work' | 'personal';
}

export interface SkillGroup {
  group: string;
  items: string[];
}

export const site = {
  /** Set after the Vercel deploy (Phase 6). The resume links here. */
  url: 'https://valay-orbit.vercel.app' as string | undefined,
};

export const profile = {
  name: 'Valay Andhariya',
  role: 'Full Stack Developer',
  location: 'Ahmedabad, Gujarat, India',
  tagline: 'Full stack developer building production web apps, microservices and cloud backends.',
  // [chat] approved 2026-12-14
  bio: [
    "I'm a full stack developer from Ahmedabad, India. I build production software end to end: React front ends, Node.js and NestJS backends, microservices, and the AWS infrastructure they run on.",
    "Since 2023 I've shipped real products in healthcare, mobility, fintech and education. That includes an AI-powered medical records platform, a ride-hailing platform with real-time dispatch and live tracking, and accounting microservices for a fintech SaaS.",
    "Away from work I build playful 3D experiences for the web with Three.js, like the star system you're flying through right now.",
  ],
  /** Resume "Objective" block. A condensed form of the bio. */
  summary:
    'Full stack developer with 3 years of production experience across healthcare, mobility, fintech and education. I build React front ends, Node.js / NestJS microservices and AWS backends, with deep experience in payment, clearinghouse, accounting and messaging integrations.',
  photo: '/images/valay.webp',
} as const;

export const contact = {
  email: 'valay104@gmail.com',
  phone: '+91 63531 11266',
  phoneHref: 'tel:+916353111266',
  github: 'https://github.com/AV1004',
  linkedin: 'https://www.linkedin.com/in/valay-andhariya-753104248/',
  instagram: 'https://www.instagram.com/valay_andhariya/',
  /** Generated from this file by scripts/resume (npm run resume). */
  resume: '/Valay_Andhariya_Resume.pdf',
} as const;

export const experience: Experience[] = [
  {
    company: 'eSparkBiz',
    role: 'Full Stack Developer',
    location: 'Ahmedabad, Gujarat',
    start: 'Sep 2025',
    end: 'Present',
    groups: [
      {
        label: 'Healthcare: AI-powered dermatology EMR',
        // [commits] ~730 commits in billing, statements, ledger, ERA, Stedi, Square
        highlights: [
          'Built the revenue-cycle side of the platform: claims, patient ledger, ERA auto-posting with hold/release/match guardrails and recoupments, Medicare repricing, and in-house CMS-1500 paper claims.',
          'Integrated the Stedi clearinghouse: real-time 270/271 eligibility with benefits breakdowns, 835 ERA remittances, 276/277 claim-status checks, and payer enrollment sync.',
          'Integrated Square payments: card on file, multi-tender orders, per-office OAuth connections, and webhooks that automatically reverse uncollected payments.',
          'Shipped patient statements end to end: email and paper generation, batching and automation, mail delivery through RevSpring, and a QR-code statement portal where patients pay online.',
          'Migrated the billing, patient-ledger and Square modules from Express to NestJS with zero-diff parity across 78 recorded API contracts.',
        ],
        board: [
          'Insurance claims, payments and patient statements, end to end',
          'Real-time insurance eligibility checks through Stedi',
          'Moved billing from Express to NestJS: 78 API contracts, zero differences',
        ],
      },
      {
        label: 'Mobility: ride-hailing platform',
        // [commits] + [code] main contributor on backend, web portals and AI service
        highlights: [
          'Built the backend for riders, drivers, hotels and businesses: TypeScript, Express, Prisma and PostgreSQL REST and Socket.IO APIs, RabbitMQ trip dispatch, driver-matching scores, smart pickup and corridor pricing.',
          'Integrated Peach Payments (card tokenization, checkout and webhooks), Twilio SMS OTP, Firebase Cloud Messaging, Google Maps Platform (Places, Directions, Distance Matrix), WhatsApp, and AWS S3 and SES with delivery tracking and inbound email replies.',
          'Built safety and operations features: SOS alerts and live trip sharing, driver-recovery workflows, ESG emissions reporting, and SMS-pumping protection for OTP signup.',
          'Built the admin, hotel and B2B portals in React 19 (Redux Toolkit, AG Grid, Recharts, deck.gl heat maps), plus a FastAPI service that uses Gemini and Google Vision for driver document OCR and verification.',
          'Deployed and operated the platform on AWS EC2 with PM2, Vercel and Render.',
        ],
        board: [
          'Backend for riders, drivers, hotels and businesses',
          'Real-time dispatch, driver matching and live trip sharing',
          'Admin, hotel and business portals in React',
        ],
      },
      {
        label: 'Restaurant tech: restaurant management platform',
        // [chat] Next.js + Supabase
        highlights: [
          'Built features on Next.js and Supabase, working across the whole Supabase stack: Postgres database functions, auth and storage.',
          'Used server-side rendering and server-sent events for live updates, and built QR-code flows and charts for dashboard pages.',
        ],
        board: ['Features on Next.js and the whole Supabase stack', 'Live updates, QR-code flows and dashboard charts'],
      },
      {
        label: 'Real estate: CMS-driven property platform',
        // [chat] Express, PostgreSQL, Sequelize, React (PERN)
        highlights: [
          'Added Google sign-in and built CMS admin panel features on a PERN stack (PostgreSQL, Express, React, Node.js) with Sequelize.',
        ],
        board: ['Google sign-in and CMS admin panel features', 'PostgreSQL, Express, React and Node.js'],
      },
    ],
    stack: [
      'TypeScript', 'NestJS', 'Express', 'PostgreSQL', 'Sequelize', 'Prisma', 'Supabase', 'RabbitMQ', 'Socket.IO',
      'React', 'Next.js', 'Redux Toolkit', 'Tailwind CSS', 'FastAPI', 'Gemini', 'AWS',
    ],
  },
  {
    company: 'Meru Technosoft Pvt. Ltd.',
    role: 'Full Stack Developer',
    location: 'Ahmedabad, Gujarat',
    start: 'Sep 2024',
    end: 'Sep 2025',
    groups: [
      {
        label: 'Fintech: AI-powered accounting SaaS',
        // [resume] + [chat] (QuickBooks, Xero, Tally, OCR, ElevenLabs)
        highlights: [
          'Integrated QuickBooks, Xero and Tally to connect customers’ accounting data.',
          'Built OCR-based document processing and voice AI features with ElevenLabs.',
          'Developed Auth, Audit, Messaging and Procurement microservices with Node.js, gRPC, PostgreSQL and MongoDB, with RBAC, multi-tenancy and an API gateway for centralized authentication.',
          'Built messaging over WhatsApp, AWS SES and Twilio SMS, and event-driven audit logging with EventBridge and SQS.',
          'Developed procurement workflows for vendor discovery, RFQs and order automation, and contributed to the React frontend (MUI, shadcn/ui, TanStack Query).',
        ],
        board: [
          'Connected QuickBooks, Xero and Tally',
          'Built the Auth, Audit, Messaging and Procurement microservices',
          'Added OCR document processing and voice AI',
        ],
      },
    ],
    stack: ['Node.js', 'gRPC', 'Microservices', 'PostgreSQL', 'MongoDB', 'AWS', 'React', 'MUI', 'shadcn/ui', 'TanStack Query'],
  },
  {
    company: 'Freelance',
    role: 'Full Stack Developer',
    start: 'Jan 2024',
    end: 'Aug 2024',
    groups: [
      {
        // [chat] freelance role: full stack + deployments, DevOps, AWS
        highlights: [
          'Education: rebuilt a UK tutoring marketplace as a full stack developer, with React, Node.js, Express and PostgreSQL.',
          'Generative AI: built an AI image-generation web app end to end with React, Node.js, Express, MongoDB and OpenAI.',
          'Owned deployments and DevOps on AWS for freelance clients.',
        ],
        board: [
          'Rebuilt a UK tutoring marketplace',
          'Built an AI image-generation app end to end',
          'Ran deployments and DevOps on AWS',
        ],
      },
    ],
    stack: ['React', 'Node.js', 'Express', 'PostgreSQL', 'MongoDB', 'AWS'],
  },
  {
    company: 'Trixcape',
    role: 'Full Stack Developer',
    start: 'Sep 2023',
    end: 'Sep 2024',
    groups: [
      {
        // [chat] 2026-12-31: first job; UPI banking and web development projects
        highlights: [
          'UPI banking: built a UPI-style banking app whose core is its security layer: an RSA-2048 key pair per user, SHA-256 signatures checked on sign-up and on every transfer, an AES-encrypted UPI PIN, and bcrypt-hashed passwords, device details and email OTPs.',
          'Web development: built MERN e-commerce apps with Redux, REST APIs and Stripe payments.',
        ],
        board: [
          'Built a UPI banking app with signed, encrypted transfers',
          'Built MERN e-commerce apps with Stripe payments',
        ],
      },
    ],
    stack: ['React', 'Redux', 'Node.js', 'Express', 'MongoDB', 'Stripe'],
  },
];

export const education = [
  {
    degree: 'Bachelor of Engineering, Computer Engineering',
    college: 'Gyanmanjari Institute of Technology, Bhavnagar', // [chat] 2026-12-31
    institution: 'Gujarat Technological University (GTU)',
    start: '2021',
    year: '2025', // [chat] 2026-12-28
    // GTU semester 8 grade report, May 2025
    cgpa: '8.93',
    cpi: '8.56',
  },
];

// Every item here is backed by [commits], [code] in Valay's own repos, or [resume].
export const skills: SkillGroup[] = [
  {
    group: 'Frontend',
    items: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'Redux Toolkit', 'TanStack Query', 'React Router', 'Tailwind CSS', 'MUI', 'shadcn/ui', 'AG Grid', 'Recharts'],
  },
  {
    group: 'Backend',
    items: ['Node.js', 'NestJS', 'Express', 'REST', 'GraphQL', 'gRPC', 'Socket.IO', 'Microservices', 'Python', 'FastAPI'],
  },
  {
    group: 'Data & messaging',
    items: ['PostgreSQL', 'MongoDB', 'Redis', 'Prisma', 'Sequelize', 'Mongoose', 'RabbitMQ'],
  },
  {
    group: 'Cloud & DevOps',
    items: ['AWS EC2', 'Lambda', 'S3', 'SQS', 'SES', 'EventBridge', 'CloudWatch', 'IAM', 'PM2', 'Docker', 'Vercel', 'Render'],
  },
  {
    group: 'Payments & fintech',
    items: ['Square', 'Stripe', 'Peach Payments', 'QuickBooks', 'Xero', 'Tally'],
  },
  {
    group: 'Healthcare',
    items: ['Stedi clearinghouse', 'X12 EDI (270/271, 276/277, 835)', 'CMS-1500 claims', 'ERA posting', 'RevSpring'],
  },
  {
    group: 'Messaging & maps',
    items: ['Twilio', 'WhatsApp', 'Firebase Cloud Messaging', 'AWS SES', 'Google Maps Platform'],
  },
  {
    group: 'AI',
    items: ['Gemini', 'Google Vision OCR', 'Document OCR', 'ElevenLabs'],
  },
  { group: '3D on the web', items: ['Three.js', 'React Three Fiber'] },
];

export const projects: Project[] = [
  // ---- Work (no names, no links, no screenshots) --------------------------------
  {
    id: 'work-healthcare',
    title: 'Medical Billing & Payments',
    industry: 'Healthcare',
    tagline: 'Revenue cycle for an AI-powered dermatology EMR',
    description:
      'An AI-native medical records platform for dermatology practices. I built its billing and revenue-cycle side: claims to insurers through a clearinghouse, real-time insurance eligibility, automatic posting of insurer payments, patient statements, and card payments.',
    myRole: 'Full stack: NestJS/Express APIs, React UI and the Express → NestJS migration of the billing modules.',
    tech: ['NestJS', 'Express', 'TypeScript', 'PostgreSQL', 'Sequelize', 'React', 'AWS SES'],
    integrations: ['Stedi', 'Square', 'RevSpring'],
    images: [],
    featured: true,
    kind: 'work',
  },
  {
    id: 'work-mobility',
    title: 'Ride-Hailing Platform',
    industry: 'Mobility',
    tagline: 'Real-time rides for riders, drivers, hotels and businesses',
    description:
      'A ride-hailing platform with taxi, carpool and van trips. It runs real-time dispatch over RabbitMQ and Socket.IO, scores drivers for each trip, and supports SOS alerts with live trip sharing. Admins, hotels and companies each get a portal, and an AI service reads and verifies driver documents.',
    myRole: 'Main developer: backend, admin/hotel/B2B web portals, AI service and deployments.',
    tech: ['TypeScript', 'Express', 'Prisma', 'PostgreSQL', 'Socket.IO', 'RabbitMQ', 'React', 'FastAPI', 'AWS'],
    integrations: ['Peach Payments', 'Twilio', 'Firebase Cloud Messaging', 'Google Maps Platform', 'WhatsApp', 'Gemini', 'Google Vision'],
    images: [],
    featured: true,
    kind: 'work',
  },
  {
    id: 'work-fintech',
    title: 'Accounting SaaS',
    industry: 'Fintech',
    tagline: 'Microservices and integrations for an AI accounting SaaS',
    description:
      'An AI-powered accounting SaaS. I built its microservices (Auth, Audit, Messaging, Procurement) and its integrations with accounting platforms, plus OCR document processing and voice AI.',
    myRole: 'Full stack: microservices, integrations and React frontend.',
    tech: ['Node.js', 'gRPC', 'PostgreSQL', 'MongoDB', 'AWS EventBridge', 'SQS', 'React'],
    integrations: ['QuickBooks', 'Xero', 'Tally', 'ElevenLabs', 'Twilio', 'WhatsApp', 'AWS SES'],
    images: [],
    featured: true,
    kind: 'work',
  },
  {
    id: 'work-edtech',
    title: 'Tutoring Marketplace',
    industry: 'Education',
    tagline: 'Rebuild of a UK tutoring marketplace',
    description: 'A full rebuild of a UK marketplace that connects students with tutors.',
    myRole: 'Freelance full stack developer, including deployments and DevOps on AWS.',
    tech: ['React', 'Node.js', 'Express', 'PostgreSQL', 'AWS'], // [chat] 2026-12-28
    images: [],
    featured: true,
    kind: 'work',
  },
  {
    id: 'work-genai',
    title: 'AI Image Studio',
    industry: 'Generative AI',
    tagline: 'AI image-generation web app',
    description: 'A web app that generates images with AI.',
    myRole: 'Freelance full stack developer, including deployments and DevOps on AWS.',
    tech: ['React', 'Node.js', 'Express', 'MongoDB', 'AWS'], // [chat] 2026-12-28
    integrations: ['OpenAI'],
    images: [],
    featured: true,
    kind: 'work',
  },

  // ---- Personal: featured ----------------------------------------------------
  {
    id: 'heliosphere',
    title: 'Heliosphere',
    tagline: '3D portfolio star system',
    description:
      'This portfolio: a star system of tiny hand-drawn worlds. Cel shading, an ink-line post-process, a walking character and spring cameras, written in Three.js and TypeScript.', // [code] this repo
    tech: ['Three.js', 'TypeScript', 'Vite', 'GLSL'],
    live: 'https://valay-orbit.vercel.app',
    github: 'https://github.com/AV1004/orbit-grand-prix',
    images: [],
    featured: true,
    kind: 'personal',
  },
  {
    id: 'ecomsphere',
    title: 'EcomSphere',
    tagline: '3D e-commerce platform',
    description:
      'A full-stack 3D e-commerce platform. You can browse and inspect products from every angle in 3D. It has a responsive Tailwind UI, Stripe checkout and REST APIs secured with JWT.',
    tech: ['React', 'React Three Fiber', 'Three.js', 'Tailwind CSS', 'Node.js', 'Express', 'MongoDB', 'Stripe', 'JWT'],
    // add `live` back when the app is online again: https://ecom-sphere.vercel.app
    github: 'https://github.com/AV1004/EcomSphere',
    images: ['/projects/econsphere.webp'],
    featured: true,
    kind: 'personal',
  },
  {
    id: 'designschema',
    title: 'DesignSchema',
    tagline: 'Visual MongoDB schema designer',
    description: 'A simple, intuitive tool to visually design and manage MongoDB schemas, so developers can create, edit and understand database structures with ease.',
    tech: ['React Router (SSR)', 'TypeScript', 'Tailwind CSS', 'Radix UI', 'Docker'],
    // add `live` back when the app is online again: https://designschema.vercel.app
    images: [], // no screenshot yet: see the replace-me checklist
    featured: true,
    kind: 'personal',
  },
  {
    id: 'cherry-fields',
    title: 'Cherry Fields Explorer',
    tagline: '3D explorable world',
    description: 'A 3D web app where you walk, run and jump through a calm landscape full of cherry blossom trees.',
    tech: ['Next.js', 'React Three Fiber', 'Three.js', 'TypeScript'],
    live: 'https://cherry-fields-explorer.vercel.app',
    github: 'https://github.com/AV1004/Cherry-Fields-Explorer-',
    images: ['/projects/metaverse.webp'],
    featured: true,
    kind: 'personal',
  },

  // ---- Personal: more projects list -------------------------------------------
  {
    id: 'upi-banking',
    title: 'UPI Banking',
    tagline: 'Banking app with signed, encrypted transfers',
    // [code] AV1004/UPIBanking + AV1004/UPIBankingAPI (crypto RSA/SHA-256, crypto-js AES, bcrypt)
    description: 'A UPI-style banking app with sign-up, account management, balance checks and fund transfers on its own REST API. Each user gets an RSA-2048 key pair; sign-up and every transfer are verified with a SHA-256 signature, the UPI PIN travels AES-encrypted, and passwords, device details and email OTPs are stored as bcrypt hashes.',
    tech: ['React', 'Material Tailwind', 'Node.js', 'Express', 'MongoDB', 'RSA + SHA-256 signatures', 'AES', 'bcrypt', 'JWT', 'Nodemailer'],
    // add `live` back when the app is online again: https://xyz-banking.vercel.app
    github: 'https://github.com/AV1004/UPIBanking',
    images: ['/projects/upiBanking.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'solar-system',
    title: 'Solar System',
    tagline: '3D solar system',
    description: 'A 3D solar system built with React Three Fiber.',
    tech: ['React Three Fiber', 'Three.js', 'React'],
    live: 'https://av1004.github.io/SolarSystemFromR3F/',
    github: 'https://github.com/AV1004/SolarSystemFromR3F',
    images: ['/projects/solarSystem.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'techsphere',
    title: 'ValayTechSphere',
    tagline: 'My previous 3D portfolio',
    description: 'My previous portfolio: an animated avatar in a 3D office scene.',
    tech: ['React Three Fiber', 'Framer Motion', 'Tailwind CSS'],
    live: 'https://valay-tech-sphere.vercel.app',
    github: 'https://github.com/AV1004/ValayTechSphere',
    images: ['/projects/ValayTechS.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'react-events',
    title: 'React Events',
    tagline: 'Social events portal',
    description: 'A social platform where users add and manage events, built to practice TanStack Query.',
    tech: ['React', 'TanStack Query', 'React Router', 'Express', 'MongoDB'],
    // add `live` back when the app is online again: https://social-events-portalfrontend-kucmphkr9.vercel.app
    github: 'https://github.com/AV1004/Social_Events_Portal',
    images: ['/projects/socialEvents.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'react-food',
    title: 'React Food',
    tagline: 'Food ordering app',
    description: 'Browse a menu, add dishes to the cart and place an order.',
    tech: ['React', 'Express'],
    live: 'https://react-food-frontend.vercel.app',
    github: 'https://github.com/AV1004/ReactFood',
    images: ['/projects/reactFood.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'dare-yourself',
    title: 'Dare Yourself',
    tagline: 'Animated challenge tracker',
    description: 'A "Challenge Yourself" web app with interactive animations.',
    tech: ['React', 'Framer Motion', 'React Router'],
    live: 'https://challenge-your-self.vercel.app',
    github: 'https://github.com/AV1004/Challenge_YourSelf',
    images: ['/projects/challengeYS.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'react-quiz',
    title: 'React Quiz',
    tagline: 'Quiz app',
    description: 'A quiz app built to practice React hooks, side effects, reducers and the Context API.',
    tech: ['React'],
    live: 'https://av1004.github.io/Quiz_App/',
    github: 'https://github.com/AV1004/Quiz_App',
    images: ['/projects/reactQuiz.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'investment',
    title: 'Investment Calculator',
    tagline: 'Investment calculator',
    description: 'A simple calculator that projects investment returns from your inputs.',
    tech: ['React'],
    live: 'https://av1004.github.io/Investment_Calculator/',
    github: 'https://github.com/AV1004/Investment_Calculator',
    images: ['/projects/investment.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'expense',
    title: 'Expense Tracker',
    tagline: 'Expense tracker',
    description: 'Track daily expenses and see monthly totals.',
    tech: ['React'],
    live: 'https://av1004.github.io/Expense_Tracker_Web_App/',
    github: 'https://github.com/AV1004/Expense_Tracker_Web_App',
    images: ['/projects/expenses.webp'],
    featured: false,
    kind: 'personal',
  },
  {
    id: 'urban-utopia',
    title: 'Urban Utopia',
    tagline: 'Node.js e-commerce',
    description: 'An e-commerce site with full CRUD on MongoDB, sessions, CSRF protection and Stripe test-mode payments.',
    tech: ['Node.js', 'Express', 'EJS', 'MongoDB', 'Stripe'],
    live: undefined, // both old live URLs are dead
    github: 'https://github.com/AV1004/ShopByNodeJs',
    images: ['/projects/urbanUtopia.webp'],
    featured: false,
    kind: 'personal',
  },
];

/**
 * Saturn (films) and Neptune (games). Each item gets an ORIGINAL illustrated poster
 * (SVG/CSS, low-poly style). No official art, logos, character designs or
 * costumes, only abstract motifs. Titles appear as plain text. [chat]
 */
export interface Favourite {
  title: string;
  /** Art direction for the original poster: abstract motif + palette. */
  motif: string;
  palette: [string, string, string];
  note?: string;
}

export const favourites = {
  loves: ['F1', 'Space and astronomy', 'Mountains', 'Islands with mountains and beaches', 'Nature', 'Chai'],
  films: [
    { title: 'Interstellar', motif: 'a thin glowing ring around a black disc, tiny spinning ship', palette: ['#0b0f1a', '#f2c879', '#e8e3d3'] },
    { title: 'Project Hail Mary', motif: 'lone figure on a hull before an amber star, a small rock-like friend', palette: ['#120d0a', '#ff9d3a', '#7fd1c7'] },
    { title: 'Spider-Man', motif: 'web lines between city rooftops at dusk', palette: ['#141a33', '#d8343f', '#f4efe6'] },
    { title: 'Iron Man', motif: 'a glowing circular core against riveted gold plates', palette: ['#1a1414', '#b8322d', '#e3b341'] },
    { title: 'The Avengers', motif: 'six lights in a circle around a rift in the sky', palette: ['#0f1626', '#4d7cff', '#f4d35e'] },
    { title: 'Avengers: Age of Ultron', motif: 'a floating city chunk, broken robot-shaped silhouette lines', palette: ['#161a1f', '#9aa5b1', '#e04f3a'] },
    { title: 'Captain America: Civil War', motif: 'a split poster, two colour fields pushing at a crack', palette: ['#1b2a4a', '#c8102e', '#f5f5f5'] },
    { title: 'X-Men', motif: 'a stylised X of light over a school silhouette', palette: ['#121212', '#f2c230', '#2b59c3'] },
  ] satisfies Favourite[],
  games: [
    { title: 'Call of Duty: Modern Warfare 2', motif: 'snowy ridge, ice-axe climb under a pale sky', palette: ['#1c2329', '#c9d3d6', '#6b8f71'], note: 'era 2009' },
    { title: 'Call of Duty (WW2 era)', motif: 'sepia field, helmet on a fence post, distant biplanes', palette: ['#2a241c', '#b49a6a', '#e6d8b5'] },
    { title: 'Need for Speed: Most Wanted', motif: 'tail-light streaks on a wet night road, police-light glow', palette: ['#0e1013', '#e6a23c', '#3a7bd5'] },
    { title: 'Plants vs. Zombies', motif: 'a cheerful sunflower and a garden lawn grid at sunset', palette: ['#2e4a1f', '#f7c948', '#8fd16a'] },
  ] satisfies Favourite[],
  /** Thali Planet: one katori per district, from the rebuild brief. [chat] */
  foodDistricts: ['Gujarati thali', 'Farsan', 'Samosa', 'Pizza', 'Pasta & noodles', 'Paneer tikka', 'Ice cream', 'Cakes'],
  favouriteFood: 'Waffles',
  food: ['All Indian food, especially Gujarati', 'Samosa, always samosa', 'Chai'],
  /** Pluto's ice crystals, one at a time. General, well-established facts. */
  facts: [
    'Sunlight takes about 8 minutes and 20 seconds to reach Earth.',
    'A day on Venus (one full spin) is longer than its year.',
    'The International Space Station circles Earth roughly every 90 minutes.',
    "Saturn's rings are made mostly of chunks of water ice.",
    'Olympus Mons on Mars is about two and a half times as tall as Mount Everest.',
    'A top F1 pit stop changes all four tyres in under two seconds.',
    'An F1 car makes so much downforce that, in theory, it could drive upside down at speed.',
    'F1 drivers can lose a few kilograms of body weight in sweat during a hot race.',
  ],
};

/**
 * Uranus → Sports. Driver names as plain text only: no photos, likenesses,
 * helmets, logos or liveries. Lines describe the sport, not how Valay plays. [chat]
 */
export const sports = {
  f1: {
    line: 'Race weekends, strategy calls and the last-lap fights.',
    /** Race numbers for the 2026 season (Verstappen: #3, confirmed by Formula 1). [chat] */
    drivers: [
      { name: 'Max Verstappen', number: 3 },
      { name: 'Lewis Hamilton', number: 44 },
      { name: 'Kimi Antonelli', number: 12 },
    ],
  },
  others: [
    { name: 'Snooker', line: 'Angles, spin and a long game of patience.' },
    { name: 'Pool', line: 'Quick racks and bank shots.' },
    { name: 'Bowling', line: 'Ten pins, one clean line.' },
  ],
};

/** Shop boards on Origin. Each value restates something above (location, role, résumé summary). [chat] */
export const signposts = [
  { label: 'Based in', value: 'Ahmedabad, India' },
  { label: 'Role', value: 'Full Stack Developer' },
  { label: 'Experience', value: '3 years' },
];
