import { db } from "./unified-db";
import { customTopics } from "@shared/schema";

// Synchronize topics between development and deployment databases
export async function syncTopics() {
  try {
    // Clear existing topics and reseed with unified set
    await db.delete(customTopics);
    
    const unifiedTopics = [
      {
        name: "Health and Well-being",
        description: "Explore physical and mental health topics for IB English B discussion",
        questions: [
          "What does being healthy mean to you personally, and what are some things you do to stay healthy?",
          "How do you think technology affects our health and well-being in modern society?",
          "What role should schools play in promoting student mental health and wellness?",
          "How has the COVID-19 pandemic changed the way people think about health and healthcare?"
        ]
      },
      {
        name: "Technology and Society",
        description: "Examine the impact of technology on modern society and human relationships",
        questions: [
          "How has social media changed the way young people communicate and form relationships?",
          "What are the biggest benefits and risks of artificial intelligence for society?",
          "Should there be limits on screen time for children and teenagers? Why or why not?",
          "How do you think technology will change education in the next 10 years?"
        ]
      },
      {
        name: "Environment and Sustainability",
        description: "Discuss environmental challenges and sustainable living practices",
        questions: [
          "What are the most effective ways individuals can help protect the environment?",
          "How does climate change affect your local community or country?",
          "Should governments prioritize economic growth or environmental protection? Why?",
          "What role do young people play in addressing environmental challenges?"
        ]
      },
      {
        name: "Cultural Diversity and Identity",
        description: "Explore cultural differences, identity, and global citizenship",
        questions: [
          "How has living in a multicultural society influenced your identity and worldview?",
          "What are the benefits and challenges of cultural diversity in schools and workplaces?",
          "How do language and culture shape the way we think and see the world?",
          "What does it mean to be a global citizen in today's interconnected world?"
        ]
      },
      {
        name: "Education and Learning",
        description: "Examine different approaches to education and lifelong learning",
        questions: [
          "How do you learn best, and what teaching methods work most effectively for you?",
          "Should traditional exams be replaced with alternative forms of assessment? Why or why not?",
          "What skills do you think are most important for success in the 21st century?",
          "How can education systems better prepare students for future careers and challenges?"
        ]
      }
    ];

    // Insert unified topics
    const insertedTopics = await db.insert(customTopics)
      .values(unifiedTopics)
      .returning();

    console.log(`[TOPIC SYNC] Synchronized ${insertedTopics.length} topics across all environments`);
    return insertedTopics;
  } catch (error) {
    console.error("[TOPIC SYNC] Failed to synchronize topics:", error);
    throw error;
  }
}

// Initialize topic synchronization
export async function initializeTopicSync() {
  try {
    const topics = await db.select().from(customTopics);
    if (topics.length === 0) {
      console.log("[TOPIC SYNC] No topics found, initializing with default set");
      await syncTopics();
    } else {
      console.log(`[TOPIC SYNC] Found ${topics.length} existing topics`);
    }
  } catch (error) {
    console.error("[TOPIC SYNC] Initialization failed:", error);
  }
}