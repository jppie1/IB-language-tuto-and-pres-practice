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
    title: "Health and Well-being",
    description: "Discuss personal health habits and lifestyle choices",
    questions: [
      "What does being healthy mean to you personally?",
      "How do you maintain a work-life balance?",
      "What role does mental health play in overall wellness?",
      "How has your understanding of health changed over time?"
    ]
  },
  {
    id: 2,
    title: "Technology and Society",
    description: "Explore the impact of technology on modern life",
    questions: [
      "How has technology changed the way we communicate?",
      "What are the benefits and drawbacks of social media?",
      "How might artificial intelligence affect future careers?",
      "What role should technology play in education?"
    ]
  },
  {
    id: 3,
    title: "Environment and Sustainability",
    description: "Discuss environmental challenges and solutions",
    questions: [
      "What environmental issues concern you most?",
      "How can individuals contribute to environmental protection?",
      "What role do governments play in addressing climate change?",
      "How can we balance economic growth with environmental protection?"
    ]
  },
  {
    id: 4,
    title: "Cultural Diversity and Identity",
    description: "Explore cultural differences and personal identity",
    questions: [
      "How does your cultural background influence your worldview?",
      "What are the benefits of living in a multicultural society?",
      "How do you define your personal identity?",
      "What role does language play in cultural identity?"
    ]
  },
  {
    id: 5,
    title: "Education and Learning",
    description: "Discuss educational systems and learning approaches",
    questions: [
      "What makes an effective learning environment?",
      "How has your approach to learning changed over time?",
      "What role should standardized testing play in education?",
      "How can education systems better prepare students for the future?"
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