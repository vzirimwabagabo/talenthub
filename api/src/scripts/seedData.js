const User = require('../models/User');
const Opportunity = require('../models/Opportunity');
const Event = require('../models/Event');
const TalentProfile = require('../models/TalentProfile');
const Volunteer = require('../models/Volunteer');
const Donation = require('../models/Donation');
const Review = require('../models/Review');
const Notification = require('../models/Notification');
const Bookmark = require('../models/Bookmark');
const MatchRequest = require('../models/MatchRequest');

async function seedDatabase() {
  try {
    const userCount = await User.countDocuments();
    if (userCount > 0) {
      console.log(`Database already has ${userCount} users. Checking opportunities & events...`);
      const oppCount = await Opportunity.countDocuments();
      if (oppCount === 0) {
        await seedOpportunitiesAndEvents();
      }
      return;
    }

    console.log('🌱 Empty database detected. Seeding comprehensive sample data...');

    // 1. Create Users
    const admin = await User.create({
      name: 'Admin User',
      email: 'admin@talenthub.com',
      password: 'Password123!',
      role: 'admin',
    });

    const participant1 = await User.create({
      name: 'Jeanne Uwimana',
      email: 'jeanne.uwimana@example.com',
      password: 'Password123!',
      role: 'participant',
    });

    const participant2 = await User.create({
      name: 'David Niyonzima',
      email: 'david.niyonzima@example.com',
      password: 'Password123!',
      role: 'participant',
    });

    const participant3 = await User.create({
      name: 'Marie Mukamana',
      email: 'marie.mukamana@example.com',
      password: 'Password123!',
      role: 'participant',
    });

    const participant4 = await User.create({
      name: 'Eric Nsabimana',
      email: 'eric.nsabimana@example.com',
      password: 'Password123!',
      role: 'participant',
    });

    const employer1 = await User.create({
      name: 'Sarah Johnson',
      email: 'sarah.johnson@techinnovate.com',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'employer',
    });

    const employer2 = await User.create({
      name: 'Michael Rodriguez',
      email: 'michael.rodriguez@globaljobs.com',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'employer',
    });

    const donor1 = await User.create({
      name: 'Patricia Williams',
      email: 'patricia.williams@impactfund.org',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'donor',
    });

    const donor2 = await User.create({
      name: 'Robert Kim',
      email: 'robert.kim@futurefoundation.org',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'donor',
    });

    const volunteerUser1 = await User.create({
      name: 'Linda Chen',
      email: 'linda.chen@communityserve.org',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'volunteer',
    });

    const volunteerUser2 = await User.create({
      name: 'James Mwizerwa',
      email: 'james.mwizerwa@hopenetwork.org',
      password: 'Password123!',
      role: 'supporter',
      supporterType: 'volunteer',
    });

    // 2. Create Talent Profiles
    const talent1 = await TalentProfile.create({
      user: participant1._id,
      bio: {
        en: 'Full-stack software engineer passionate about building accessible web and mobile applications using React, TypeScript, and Node.js.',
        fr: 'Ingénieur logiciel full-stack passionné par le développement d applications web et mobiles accessibles.',
        sw: 'Mhandisi wa programu mwenye shauku ya kujenga mifumo ya wavuti na simu.',
        rw: 'Inzobere mu by ikoranabuhanga n iterambere rya porogaramu z mudasobwa.',
      },
      skills: ['React', 'TypeScript', 'Node.js', 'PostgreSQL', 'Tailwind CSS', 'GraphQL'],
      experienceLevel: 'expert',
      availability: 'full-time',
    });

    const talent2 = await TalentProfile.create({
      user: participant2._id,
      bio: {
        en: 'Data scientist and machine learning enthusiast with experience in Python, pandas, NLP, and building predictive analytics models.',
        fr: 'Scientifique des données et passionné de machine learning avec expérience en Python et analyse prédictive.',
        sw: 'Mwanasayansi wa data mwenye uzoefu wa Python na uchanganuzi wa data.',
        rw: 'Inzobere mu gusesengura no gukoresha amakuru y ikoranabuhanga.',
      },
      skills: ['Python', 'Machine Learning', 'SQL', 'FastAPI', 'Pandas', 'Data Visualization'],
      experienceLevel: 'intermediate',
      availability: 'freelance',
    });

    const talent3 = await TalentProfile.create({
      user: participant3._id,
      bio: {
        en: 'UI/UX product designer focused on creating intuitive user experiences, design systems, and inclusive digital interfaces.',
        fr: 'Designer de produits UI/UX axé sur la création d expériences utilisateur intuitives.',
        sw: 'Mbunifu wa UI/UX anayezingatia uzoefu rahisi wa mtumiaji.',
        rw: 'Umunyabugeni ukora ibishushanyo mbonera by imikoreshereze ya porogaramu.',
      },
      skills: ['Figma', 'UI/UX Design', 'Design Systems', 'User Research', 'Prototyping', 'HTML/CSS'],
      experienceLevel: 'expert',
      availability: 'part-time',
    });

    const talent4 = await TalentProfile.create({
      user: participant4._id,
      bio: {
        en: 'Backend developer and cloud infrastructure enthusiast with hands-on experience in Docker, Kubernetes, and scalable microservices.',
        fr: 'Développeur backend et passionné d infrastructure cloud avec Docker et Kubernetes.',
        sw: 'Msanidi programu wa nyuma mwenye uzoefu wa Docker na mifumo ya wingu.',
        rw: 'Inzobere muri seriveri n imiyoboro y ikoranabuhanga.',
      },
      skills: ['Node.js', 'Go', 'Docker', 'Kubernetes', 'MongoDB', 'AWS'],
      experienceLevel: 'intermediate',
      availability: 'full-time',
    });

    // 3. Create Volunteers
    await Volunteer.create({
      user: volunteerUser1._id,
      bio: {
        en: 'Experienced career coach and technical mentor passionate about helping youth transition into tech careers.',
        fr: 'Coach de carrière expérimenté aidant les jeunes à faire la transition vers la tech.',
        sw: 'Mshauri wa kazi mwenye uzoefu anayesaidia vijana kuingia katika tasnia ya teknolojia.',
        rw: 'Umujyanama mu by umwuga ufasha urubyiruko kwinjira mu mwuga w ikoranabuhanga.',
      },
      skills: ['Career Coaching', 'Technical Mentorship', 'Resume Review', 'Interview Prep'],
      availability: 'part-time',
      interests: ['Youth Empowerment', 'Education', 'Tech Diversity'],
    });

    await Volunteer.create({
      user: volunteerUser2._id,
      bio: {
        en: 'Community organizer and open-source advocate volunteering to teach coding workshops in underserved communities.',
        fr: 'Organisateur communautaire et défenseur de l open-source donnant des ateliers de programmation.',
        sw: 'Mratibu wa jamii anayefundisha warsha za programu.',
        rw: 'Ufasha abaturage mu bikorwa by ikoranabuhanga n amasomo yo gutunganya porogaramu.',
      },
      skills: ['Coding Workshops', 'Community Organizing', 'Public Speaking', 'Open Source'],
      availability: 'occasional',
      interests: ['Community Development', 'Digital Literacy', 'Open Access'],
    });

    // 4. Create Opportunities
    const opp1 = await Opportunity.create({
      title: 'Senior Frontend Engineer (React / TypeScript)',
      description: 'Join TechInnovate to architect and build next-generation collaboration tools for distributed global teams. You will work closely with design and backend teams to deliver lightning-fast, accessible interfaces.',
      category: 'job',
      location: 'Kigali, Rwanda (Hybrid)',
      postedBy: employer1._id,
      applyUrl: 'https://techinnovate.com/careers/frontend-sr',
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    const opp2 = await Opportunity.create({
      title: 'Full-Stack Software Development Internship',
      description: 'A 6-month paid internship program designed for early-career developers. Receive mentorship, work on real production features, and learn modern full-stack engineering best practices.',
      category: 'internship',
      location: 'Remote (Worldwide)',
      postedBy: employer2._id,
      applyUrl: 'https://globaljobs.com/internships/fullstack-2026',
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    const opp3 = await Opportunity.create({
      title: 'Tech Diversity Fellowship Grant 2026',
      description: 'The Impact Fund offers up to $5,000 stipends for underrepresented builders creating open-source tools, climate-tech solutions, or community health applications.',
      category: 'grant',
      location: 'Global / Online',
      postedBy: employer1._id,
      applyUrl: 'https://impactfund.org/grants/apply',
      deadline: new Date(Date.now() + 21 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    const opp4 = await Opportunity.create({
      title: 'Community Tech Mentor (Volunteer)',
      description: 'Volunteer 3 hours per week to guide junior developers through career challenges, resume building, and technical mock interviews.',
      category: 'volunteering',
      location: 'Virtual',
      postedBy: employer2._id,
      applyUrl: 'https://talenthub.com/volunteer',
      deadline: new Date(Date.now() + 45 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    const opp5 = await Opportunity.create({
      title: 'Women in Tech Leadership Scholarship',
      description: 'Full tuition scholarship for intensive cloud architecture and software engineering leadership certifications.',
      category: 'scholarship',
      location: 'Hybrid / Online',
      postedBy: employer1._id,
      applyUrl: 'https://techinnovate.com/scholarships/women-in-tech',
      deadline: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    // 5. Create Events
    await Event.create({
      title: 'TalentHub Global Tech Career Fair 2026',
      description: 'Connect directly with hiring managers, top startups, and global tech leaders. Features keynote panels, resume clinics, and on-the-spot interviews.',
      startDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 5 * 24 * 60 * 60 * 1000 + 4 * 60 * 60 * 1000),
      location: 'Kigali Convention Centre & Virtual Livestream',
      organizer: employer1._id,
      attendees: [participant1._id, participant2._id, participant3._id],
      isVirtual: false,
    });

    await Event.create({
      title: 'Mastering Modern Full-Stack Development with TypeScript & AI',
      description: 'Hands-on interactive workshop covering clean architecture, state management, automated testing, and integrating AI workflows.',
      startDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 10 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000),
      location: 'Online Webinar (Google Meet)',
      organizer: employer2._id,
      attendees: [participant1._id, participant4._id],
      isVirtual: true,
    });

    await Event.create({
      title: 'Community Mentor & Volunteer Orientation',
      description: 'Orientation session for all volunteers and mentors joining TalentHub programs this semester.',
      startDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000),
      endDate: new Date(Date.now() + 2 * 24 * 60 * 60 * 1000 + 90 * 60 * 1000),
      location: 'Online (Zoom)',
      organizer: volunteerUser1._id,
      attendees: [volunteerUser1._id, volunteerUser2._id, participant3._id],
      isVirtual: true,
    });

    // 6. Create Donations
    await Donation.create({
      donor: donor1._id,
      amount: 1500,
      currency: 'USD',
      message: 'Proud to support emerging technology talent in East Africa!',
    });

    await Donation.create({
      donor: donor2._id,
      amount: 750,
      currency: 'USD',
      message: 'Dedicated to education scholarships and student grants.',
    });

    await Donation.create({
      donor: donor1._id,
      amount: 500,
      currency: 'USD',
      message: 'For the annual developer hackathon prizes.',
    });

    // 7. Create Reviews
    await Review.create({
      talentProfile: talent1._id,
      reviewer: employer1._id,
      rating: 5,
      comment: 'Jeanne demonstrated exceptional technical mastery and communication while collaborating on our design system sprint.',
    });

    await Review.create({
      talentProfile: talent3._id,
      reviewer: employer2._id,
      rating: 5,
      comment: 'Marie transformed our product wireframes into clean, accessible, high-converting interfaces. Highly recommended!',
    });

    // 8. Create Match Requests
    await MatchRequest.create({
      talent: participant1._id,
      opportunity: opp1._id,
      matchScore: 0.94,
      status: 'pending',
      message: 'I have 4+ years of React/TypeScript experience and would love to contribute to TechInnovate.',
    });

    await MatchRequest.create({
      talent: participant2._id,
      opportunity: opp2._id,
      matchScore: 0.88,
      status: 'approved',
      reviewedBy: employer2._id,
      message: 'Excited about the machine learning and data engineering aspects of this role.',
    });

    // 9. Create Bookmarks
    await Bookmark.create({
      user: participant1._id,
      itemType: 'Opportunity',
      itemId: opp1._id,
    });

    await Bookmark.create({
      user: participant1._id,
      itemType: 'Opportunity',
      itemId: opp3._id,
    });

    // 10. Create Notifications
    await Notification.create({
      recipient: participant1._id,
      type: 'info',
      message: 'Welcome to TalentHub! Complete your profile to start receiving matched job opportunities.',
      read: true,
    });

    await Notification.create({
      recipient: participant1._id,
      type: 'message',
      message: 'TechInnovate viewed your portfolio project.',
      read: false,
    });

    await Notification.create({
      recipient: admin._id,
      type: 'alert',
      message: 'New match requests and applications submitted for review.',
      read: false,
    });

    console.log('✅ Seed data created successfully!');
  } catch (error) {
    console.error('❌ Error seeding database:', error);
  }
}

async function seedOpportunitiesAndEvents() {
  try {
    const admin = await User.findOne({ role: 'admin' });
    const employer = await User.findOne({ role: 'supporter', supporterType: 'employer' }) || admin;
    if (!employer) return;

    await Opportunity.create({
      title: 'Senior Frontend Engineer (React / TypeScript)',
      description: 'Join TechInnovate to architect and build next-generation collaboration tools for distributed global teams.',
      category: 'job',
      location: 'Kigali, Rwanda (Hybrid)',
      postedBy: employer._id,
      applyUrl: 'https://techinnovate.com/careers/frontend-sr',
      deadline: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      isActive: true,
    });

    await Opportunity.create({
      title: 'Full-Stack Software Development Internship',
      description: 'A 6-month paid internship program designed for early-career developers.',
      category: 'internship',
      location: 'Remote (Worldwide)',
      postedBy: employer._id,
      applyUrl: 'https://globaljobs.com/internships/fullstack-2026',
      deadline: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      isActive: true,
    });
  } catch (e) {
    console.error('Error seeding extra items:', e);
  }
}

module.exports = { seedDatabase };
