// Simple in-memory topics system that works immediately
export interface SimpleTopic {
  id: number;
  title: string;
  description: string;
  questions: string[];
}

// Hardcoded topics that will always work
export const defaultTopics: SimpleTopic[] = [
  {
    id: 1,
    title: "DP1 IB English B -How Do Young Adults Deal With Stress?",
    description: "Useful Phrases and Idioms: Transition Phrases: I would say / While / Despite / It depends / On the other hand / For example / As a result / In my opinion / For instance Instructions: Use this worksheet in small groups to discuss how young adults experience and respond to stress. All questions and examples are based on the article \"The Dangers of Long-Term Stress\" by Earl Hipp. This activity connects to the IB theme of 'Identities', especially the link between identity and health. How we deal with stress reflects our emotional awareness, lifestyle choices, and cultural expectations. Idioms: under pressure, at your limit, burn out, out of control, feel the weight of the world, get through the day",
    questions: [
      "1. What is long-term stress?",
      "2. Why don't many young people realize they're stressed?",
      "3. How do young people try to cope with stress?",
      "4. What does the article say about today's culture and stress?",
      "5. What are some signs that someone is under too much stress?",
      "6. Why is it important to understand your stress?"
    ]
  },
  {
    id: 2,
    title: "DP2 IB English B – Discussion Scaffold: Language and Identity",
    description: "IB English B – Discussion Scaffold: Language and Identity IB Theme: Identities Research Question: In what ways does language shape our identity? The model answers use different answer structures such as REE, PREP, Past-Now-Future, Compare–Contrast–Conclude, OSC, and Experience–Reflection–Lesson.",
    questions: [
      "1. Do you feel different when you speak a different language? (REE)",
      "Model Answer:",
      "2. Can speaking another language change how you think? (PREP)",
      "3. Do you act or behave differently depending on the language you",
      "4. Why might someone feel 'more free' in a second language? (OSC)",
      "5. How can language connect people to culture and tradition? (REE)",
      "6. Do you think you can lose part of your identity if you stop using your first language?",
      "7. What challenges do people face when speaking in a new language?"
    ]
  },
  {
    id: 3,
    title: "Identity - Learner Profiles",
    description: "Please ask the specific questions in any order",
    questions: [
      "1. What does \"identity\" mean to you? What are some things that make up your identity?",
      "2. What culture do you feel part of? What are some things that are special about that culture?",
      "3. What is your nationality? Has it influenced your identity?",
      "4. What is your background? What kind of family or education do you come from?",
      "5. What are some values that are important to you? Why?",
      "6. What is one experience that changed your life or taught you something?",
      "7. What does \"diversity\" mean to you? Have you seen or experienced diversity?",
      "8. What does it mean to be open-minded? Can you give an example?",
      "9. What is empathy? When did you feel empathy for someone?",
      "10. Why is inclusion important in schools or society?",
      "11. What is a global citizen? Do you think you are one?",
      "12. What are some of your personal qualities?",
      "13. Do you think you are an inquirer? What do you like to learn about?",
      "14. Have you ever been a risk-taker? What did you do?",
      "15. What makes someone a good communicator? Do you think you are one?"
    ]
  },
  {
    id: 4,
    title: "🌍 Exploring Cultural Impact",
    description: "Please ask the specific questions in any order",
    questions: [
      "Have you ever traveled to a different country? What was different from your own culture?",
      "What can we learn by living in another culture for a long time?",
      "Why is it sometimes difficult to adapt to another culture?",
      "Do you think people who travel become more open-minded? Why or why not?",
      "What are some challenges migrants face when moving to a new place?",
      "How would travelling to or living in another culture affect your world view?"
    ]
  },
  {
    id: 5,
    title: "Research Question B: To what extent does travelling improve our cultural tolerance?",
    description: "provide clear instruction on grammar and transistion phrases",
    questions: [
      "What does cultural tolerance mean to you?",
      "Have you ever met someone from a different country? How did you feel?",
      "What can we learn about people by traveling to their countries?",
      "Do you think it's easy or hard to understand people who live very differently from you? Why?",
      "Can travelling help reduce stereotypes or prejudice? How?",
      "What is the difference between being tolerant and just being polite?",
      "Can you still be tolerant without travelling? How?",
      "Are there any negative effects of tourism on local cultures?"
    ]
  },
  {
    id: 6,
    title: "Exploring Migration, Immigration, and Asylum",
    description: "Please ask the specific questions in any order",
    questions: [
      "What is migration? Can you give an example?",
      "How is immigration different from migration?",
      "Why do some people become asylum seekers?",
      "What kind of support do asylum seekers need when they arrive in a new country?",
      "Why is it important to understand the difference between migration and asylum seeking?",
      "What might be difficult about being an asylum seeker compared to a migrant or immigrant?",
      " How is migration different from immigration and asylum seeking?"
    ]
  }
];

export class SimpleTopicsService {
  private topics: SimpleTopic[] = [...defaultTopics];

  getAllTopics(): SimpleTopic[] {
    return this.topics;
  }

  getTopic(id: number): SimpleTopic | undefined {
    return this.topics.find(topic => topic.id === id);
  }

  addTopic(topic: Omit<SimpleTopic, 'id'>): SimpleTopic {
    const newTopic: SimpleTopic = {
      id: Math.max(...this.topics.map(t => t.id)) + 1,
      ...topic
    };
    this.topics.push(newTopic);
    return newTopic;
  }
}

export const simpleTopicsService = new SimpleTopicsService();