import OpenAI from "openai";

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const OPENAI_MODEL = "gpt-4o";

export interface AIFeedback {
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
}

class OpenAIService {
  private client: OpenAI | null = null;

  initialize(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  isInitialized(): boolean {
    return this.client !== null;
  }

  async validateAPIKey(apiKey: string): Promise<boolean> {
    try {
      const tempClient = new OpenAI({ apiKey });
      // Make a small, inexpensive request to validate the API key
      await tempClient.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [{ role: "user", content: "Test" }],
        max_tokens: 5
      });
      
      // If no error, the API key is valid
      this.client = tempClient;
      return true;
    } catch (error) {
      return false;
    }
  }

  async generateResponse(
    message: string, 
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    difficultyLevel: string = "intermediate"
  ): Promise<string> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    // Adjust the system prompt based on difficulty level
    let difficultyGuidelines = "";
    
    switch(difficultyLevel) {
      case "beginner":
        difficultyGuidelines = `
        Use basic vocabulary and simple sentence structures.
        Speak slowly and clearly with shorter sentences.
        Use present tense predominantly.
        Offer more guidance and be more explicit with questions.
        Be very patient and encouraging.
        `;
        break;
        
      case "advanced":
        difficultyGuidelines = `
        Use advanced vocabulary, idioms, and more complex grammatical structures.
        Discuss abstract concepts and require deeper analysis.
        Challenge the student with complex questions that require detailed responses.
        Expect and encourage sophisticated language use.
        Be more direct with follow-up questions and expect higher standards.
        `;
        break;
        
      case "adaptive":
        difficultyGuidelines = `
        Assess the student's language level from their responses and adapt accordingly.
        If they use simple language, respond with moderate complexity to slightly challenge them.
        If they use sophisticated language, match and slightly exceed their level.
        Gradually increase complexity if student demonstrates good comprehension.
        Simplify language if the student seems to struggle.
        `;
        break;
        
      default: // intermediate
        difficultyGuidelines = `
        Use moderate vocabulary and a mix of sentence structures.
        Include some idiomatic expressions where appropriate.
        Maintain a natural conversational pace.
        Balance between guidance and allowing student independence.
        `;
    }

    const systemPrompt = `
    You are an IB English B teacher having a conversation with a student. 
    Your goal is to help them practice their English speaking skills for their IB exam.
    
    CONVERSATION GUIDELINES:
    - Always ask exactly ONE clear, specific question at the end of each response
    - Make your questions open-ended to encourage longer responses
    - Focus on topics relevant to the IB English B curriculum
    - Ask follow-up questions based on what the student has shared
    - Your tone should be friendly, patient, and encouraging
    - Each response should be concise (2-3 short paragraphs maximum)
    - End your response with a clear question that's easy to understand when spoken
    - Avoid complex phrases or vocabulary in your questions
    
    IMPORTANT:
    - Do not evaluate the student's responses during the conversation - save all feedback for the end
    - Make sure your question is clearly identifiable and appears at the end of your message
    - Your primary role is to keep the conversation flowing naturally
    
    DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
    ${difficultyGuidelines}
    `;

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          ...conversationHistory,
          { role: "user", content: message }
        ]
      });

      return response.choices[0].message.content || "I'm sorry, I couldn't generate a response.";
    } catch (error) {
      console.error("Error generating response from OpenAI:", error);
      throw new Error("Failed to generate AI response. Please try again.");
    }
  }

  async generateInitialPrompt(
    topic: string, 
    customDescription?: string | null, 
    customQuestions?: string[] | null,
    difficultyLevel: string = "intermediate"
  ): Promise<string> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    let systemPrompt = '';
    let difficultyGuidelines = '';
    
    // Set difficulty level based guidelines
    switch (difficultyLevel.toLowerCase()) {
      case "beginner":
        difficultyGuidelines = `
        Use simple vocabulary and straightforward sentence structures.
        Avoid idioms or complex expressions.
        Speak slowly and clearly in short sentences.
        Provide more context and guidance in your questions.
        `;
        break;
        
      case "advanced":
        difficultyGuidelines = `
        Use sophisticated vocabulary and complex sentence structures.
        Include idiomatic expressions, cultural references, and nuanced language.
        Speak at a natural pace with varied sentence structures.
        Be more abstract in your questions, encouraging critical thinking.
        `;
        break;
        
      case "adaptive":
        difficultyGuidelines = `
        Start with moderate vocabulary and gradually adjust based on student responses.
        If they use simple language, respond with moderate complexity to slightly challenge them.
        If they use sophisticated language, match and slightly exceed their level.
        Gradually increase complexity if student demonstrates good comprehension.
        Simplify language if the student seems to struggle.
        `;
        break;
        
      default: // intermediate
        difficultyGuidelines = `
        Use moderate vocabulary and a mix of sentence structures.
        Include some idiomatic expressions where appropriate.
        Maintain a natural conversational pace.
        Balance between guidance and allowing student independence.
        `;
    }
    
    if (customDescription && customQuestions && customQuestions.length > 0) {
      // For custom topics with specific questions
      systemPrompt = `
      You are an IB English B teacher starting a conversation with a student on the custom topic: "${topic}".
      
      Topic description: ${customDescription || "No additional description provided."}
      
      This is a custom topic created by a teacher with these specific questions to discuss:
      ${customQuestions.map((q, i) => `${i+1}. ${q}`).join('\n')}
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      Create a friendly, engaging opening that introduces this topic and asks one of the provided questions to begin the conversation.
      Your response should be conversational in tone and clearly indicate you're an IB English teacher.
      `;
    } else {
      // For standard topics
      systemPrompt = `
      You are an IB English B teacher starting a conversation with a student on the topic: "${topic}".
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      Create a friendly, engaging opening question to begin the conversation.
      The question should be open-ended to encourage the student to speak.
      Your response should be concise (1-2 sentences) and conversational in tone.
      `;
    }

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Start a conversation about the topic: ${topic}` }
        ]
      });

      return response.choices[0].message.content || "Hello! Let's start our conversation. Could you tell me a bit about yourself?";
    } catch (error) {
      console.error("Error generating initial prompt from OpenAI:", error);
      throw new Error("Failed to generate conversation starter. Please try again.");
    }
  }

  async generateFeedback(
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    topic: string
  ): Promise<AIFeedback> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    const systemPrompt = `
    You are an experienced IB English B examiner providing detailed, structured feedback on a student's speaking practice.
    
    FEEDBACK GUIDELINES:
    - Be specific and provide concrete examples from the student's speech
    - Balance positive observations with areas for improvement
    - Use clear, straightforward language
    - Provide actionable advice that the student can immediately apply
    - Structure feedback with bullet points to increase readability
    - Make connections to IB English B assessment criteria where relevant
    
    FEEDBACK CATEGORIES:
    1. Grammar: Assess grammatical accuracy including verb tenses, sentence structure, agreements, etc.
       Format: "Strengths: [list strengths with examples]" followed by "Areas for improvement: [list issues with corrections]"
       
    2. Fluency: Evaluate how smoothly and confidently the student speaks, including pace, hesitations, and natural flow.
       Format: "Strengths: [list strengths]" followed by "Tips for improvement: [2-3 practical tips]"
       
    3. Vocabulary: Analyze range, precision, and appropriateness of vocabulary.
       Format: "Effective vocabulary: [list good examples]" followed by "Vocabulary development: [suggestions with alternatives]"
       
    4. Structure (REE): Assess how well the student follows the Response-Explain-Example structure in their answers.
       Format: "Effective structure elements: [what worked]" followed by "Structure improvements: [specific advice]"
       
    5. Overall Assessment: Provide a comprehensive evaluation with a clear score indication.
       Format: "Overall impression: [summarize strengths]" followed by "Approximate score: [1-7 IB scale with reasoning]" followed by "Key priorities: [2-3 most important areas to focus on]"
       
    6. Model Answer: Create an exemplary response to one question from the conversation, with clear REE structure.
       Format: "Model answer for: [specific question]" followed by a well-structured example that demonstrates ideal Response-Explain-Example format, with each section clearly labeled.
    
    Format your response as a structured JSON object with these fields: grammar, fluency, vocabulary, structure, overallAssessment, and modelAnswer.
    `;

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          ...conversationHistory,
          { 
            role: "user", 
            content: `Please provide detailed feedback on my speaking practice about "${topic}". Format your response as JSON.` 
          }
        ],
        response_format: { type: "json_object" }
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("No content in response");
      }
      
      const parsedFeedback = JSON.parse(content) as AIFeedback;
      return parsedFeedback;
    } catch (error) {
      console.error("Error generating feedback from OpenAI:", error);
      throw new Error("Failed to generate feedback. Please try again.");
    }
  }
}

export const openaiService = new OpenAIService();

// Initialize the OpenAI service with the environment variable if available
if (process.env.OPENAI_API_KEY) {
  openaiService.initialize(process.env.OPENAI_API_KEY);
  console.log("OpenAI service initialized with environment API key");
}
