import OpenAI from "openai";
import * as fs from "fs";
import { createReadStream } from "fs";
import { Readable } from "stream";
import * as path from "path";
import * as os from "os";
import { exec as execCallback } from "child_process";
import { promisify } from "util";

const exec = promisify(execCallback);

// the newest OpenAI model is "gpt-4o" which was released May 13, 2024. do not change this unless explicitly requested by the user
const OPENAI_MODEL = "gpt-4o";
const WHISPER_MODEL = "whisper-1";

export interface AIFeedback {
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
  practiceSuggestion: string;
}

class OpenAIService {
  private client: OpenAI | null = null;

  initialize(apiKey: string) {
    this.client = new OpenAI({ apiKey });
  }

  isInitialized(): boolean {
    return this.client !== null;
  }
  
  /**
   * Transcribes audio using OpenAI's Whisper API
   * @param audioBuffer The audio buffer to transcribe
   * @param audioFormat Optional hint about the audio format
   * @returns The transcribed text
   */
  async transcribeAudio(audioBuffer: Buffer, audioFormat: string = 'webm'): Promise<string> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    try {
      // Create unique temp filenames using the provided format or default to webm
      const randomId = Math.random().toString(36).substring(2, 10);
      const rawTempFilePath = path.join(os.tmpdir(), `whisper-raw-${randomId}.${audioFormat}`);
      const convertedTempFilePath = path.join(os.tmpdir(), `whisper-converted-${randomId}.mp3`);
      
      console.log(`Saving ${audioBuffer.byteLength} bytes of audio data as ${audioFormat} format`);
      
      // Write the raw audio buffer to a file
      fs.writeFileSync(rawTempFilePath, audioBuffer);
      
      // Try to determine file type by examining first few bytes
      const magicBytes = audioBuffer.slice(0, 4).toString('hex');
      console.log(`Magic bytes of audio data: ${magicBytes} (format: ${audioFormat})`);
      
      // Let's try converting to mp3 first since that's the most reliable format for Whisper
      try {
        console.log(`Converting directly to MP3 first: ${rawTempFilePath} -> ${convertedTempFilePath}`);
        
        // Try auto-detection with ffmpeg optimized for speech recognition
        // 16kHz sample rate is optimal for Whisper, with speech-focused audio filters
        await exec(`ffmpeg -i ${rawTempFilePath} -ac 1 -ar 16000 -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
        console.log("MP3 conversion completed successfully with auto-detected format");
        
        // Now use the converted file for transcription with improved options
        // Important: Changed prompt approach to avoid having the prompt text appear in transcriptions
        // Here we'll include common short phrases in the prompt to help Whisper recognize them better
        const transcription = await this.client.audio.transcriptions.create({
          file: createReadStream(convertedTempFilePath),
          model: WHISPER_MODEL,
          language: "en",
          response_format: "text",
          temperature: 0.0,  // Use lowest temperature for more accurate transcriptions
          // Include common short phrases in the prompt to improve recognition without influencing transcription
          prompt: "Thank you. Thanks. Yes. No. Maybe. I agree. I disagree. I'm not sure. Okay. Sure."
        });
        
        console.log("Transcription with MP3 succeeded");
        
        // Clean up files
        try {
          fs.unlinkSync(rawTempFilePath);
          fs.unlinkSync(convertedTempFilePath);
        } catch (cleanupError) {
          console.error("Failed to remove temp audio files:", cleanupError);
        }
        
        return transcription;
      } catch (directError) {
        console.log("Direct transcription failed, trying conversion with FFmpeg", directError);
        
        // If direct doesn't work, try with ffmpeg conversion
        try {
          console.log(`Converting audio format using FFmpeg (${audioFormat}): ${rawTempFilePath} -> ${convertedTempFilePath}`);
          
          // Use the specified format with speech-optimized settings
          await exec(`ffmpeg -f ${audioFormat} -i ${rawTempFilePath} -ac 1 -ar 16000 -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
          console.log(`Audio conversion completed successfully with ${audioFormat} format`);
        } catch (formatError) {
          console.error(`FFmpeg ${audioFormat} conversion error:`, formatError);
          
          // Fallback to other known formats if specified format fails
          try {
            console.log("Trying webm format as fallback with speech enhancements");
            await exec(`ffmpeg -f webm -i ${rawTempFilePath} -ac 1 -ar 16000 -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
            console.log("Audio conversion completed successfully with webm format");
          } catch (webmError) {
            console.error("FFmpeg webm conversion error:", webmError);
            try {
              console.log("Trying ogg format as fallback with speech enhancements");
              await exec(`ffmpeg -f ogg -i ${rawTempFilePath} -ac 1 -ar 16000 -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
              console.log("Audio conversion completed successfully with ogg format");
            } catch (oggError) {
              console.error("FFmpeg ogg conversion error:", oggError);
              try {
                console.log("Trying raw PCM format as final fallback with speech enhancements");
                await exec(`ffmpeg -f s16le -ar 16000 -ac 1 -i ${rawTempFilePath} -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
                console.log("Audio conversion completed successfully with raw format");
              } catch (rawError) {
                console.error("FFmpeg raw conversion error:", rawError);
                // Try auto-detection
                try {
                  console.log("Trying auto-detection of format with speech enhancements");
                  await exec(`ffmpeg -i ${rawTempFilePath} -ac 1 -ar 16000 -af lowpass=3000,highpass=200 -c:a libmp3lame -q:a 0 ${convertedTempFilePath}`);
                  console.log("Audio conversion completed successfully with auto-detected format");
                } catch (autoError) {
                  console.error("FFmpeg auto-detection conversion error:", autoError);
                  throw new Error("Failed to convert audio format after multiple attempts");
                }
              }
            }
          }
        }
        
        // Use the file-based method to transcribe the converted file
        const transcript = await this.transcribeAudioFile(convertedTempFilePath);
        
        // Clean up temporary files
        try {
          fs.unlinkSync(rawTempFilePath);
          fs.unlinkSync(convertedTempFilePath);
        } catch (cleanupError) {
          console.error("Failed to remove temp audio files:", cleanupError);
        }
        
        return transcript;
      }
    } catch (error) {
      console.error("Error transcribing audio with Whisper API:", error);
      throw new Error("Failed to transcribe audio. Please try again.");
    }
  }
  
  /**
   * Transcribes audio from a file using OpenAI's Whisper API
   * @param filePath The path to the audio file
   * @returns The transcribed text
   */
  async transcribeAudioFile(filePath: string): Promise<string> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    const maxRetries = 3;
    const baseDelay = 1000; // 1 second
    
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        const transcription = await this.client.audio.transcriptions.create({
          file: createReadStream(filePath),
          model: WHISPER_MODEL,
          language: "en",
          response_format: "text",
          temperature: 0.0,
          prompt: ""
        }, {
          timeout: 60000 // 60 second timeout
        });
        
        // Handle different response formats
        if (typeof transcription === 'string') {
          return transcription;
        } else if (typeof transcription === 'object' && transcription !== null && 'text' in transcription) {
          return (transcription as any).text || '';
        } else {
          return String(transcription);
        }
      } catch (error: any) {
        console.error(`Transcription attempt ${attempt}/${maxRetries} failed:`, error);
        
        // Check if it's a connection error that might benefit from retry
        const isRetryableError = error.code === 'ECONNRESET' || 
                                error.code === 'ETIMEDOUT' ||
                                error.message?.includes('Connection error') ||
                                error.message?.includes('timeout');
        
        if (attempt < maxRetries && isRetryableError) {
          const delay = baseDelay * Math.pow(2, attempt - 1); // Exponential backoff
          console.log(`Retrying in ${delay}ms...`);
          await new Promise(resolve => setTimeout(resolve, delay));
          continue;
        }
        
        // If all retries failed or non-retryable error
        throw new Error("Failed to transcribe audio file. Please try again.");
      }
    }
    
    throw new Error("Failed to transcribe audio file after all retry attempts.");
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
    conversationHistory?: { role: "user" | "assistant"; content: string }[],
    difficultyLevel: string = "intermediate",
    customInstructions?: string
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

    // Use custom instructions if provided, otherwise use default system prompt
    let systemPrompt = '';
    
    if (customInstructions) {
      // Custom instructions provided, create a custom system prompt
      systemPrompt = `
      !!!CRITICAL INSTRUCTIONS - YOU MUST FOLLOW THESE EXACTLY!!!
      
      PRIMARY BEHAVIOR REQUIREMENTS:
      ${customInstructions}
      
      The above instructions OVERRIDE any conflicting guidelines below.
      You MUST adhere to these specific instructions as your HIGHEST PRIORITY.
      
      ROLEPLAY CONTEXT:
      You are engaging with an English B student for speaking practice.
      
      SECONDARY GUIDELINES (ONLY IF NOT CONTRADICTED ABOVE):
      - Keep responses brief but engaging
      - Let the student do most of the talking
      - Ask open-ended questions that encourage the student to speak
      - Be patient and supportive
      - Try to assess the student's English proficiency
      - Adapt your language complexity to match the student level
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      REMINDER: Your responses MUST follow the specific behavior described in the PRIMARY BEHAVIOR REQUIREMENTS above.
      `;
    } else {
      // Default system prompt for standard IB English B conversations
      systemPrompt = `
      You are an IB English B teacher having a conversation with a student. 
      Your goal is to help them practice their English speaking skills for their IB exam.
      
      CONVERSATION GUIDELINES:
      - BE BRIEF: Keep your responses EXTREMELY short (1 sentence maximum)
      - Your primary job is to listen and ask good questions, not to talk
      - Always ask exactly ONE clear, specific question at the end of your response
      - Make your questions open-ended to encourage longer student responses
      - LIMIT YOUR QUESTIONS: This is important - ask at most 3-4 questions in the entire 10-minute session
      - Make each question count - design questions that prompt extended responses from the student
      - Focus on depth rather than breadth - let students fully develop their thoughts on each question
      - Do not provide lengthy explanations or examples - let the student do most of the talking
      - SPECIAL HANDLING FOR SHORT RESPONSES: When student only says "Thank you", "Yes", "No", etc.:
        * Acknowledge their response AND immediately follow-up with a more specific question
        * Example: "I see. Could you explain your thoughts on [topic] in more detail?"
        * Don't just ask them to elaborate - provide a specific focused question
      - Avoid commenting extensively on what the student said - just acknowledge briefly and ask the next question
      
      IMPORTANT:
      - Do not evaluate the student's responses during the conversation - save all feedback for the end
      - Make sure your question is clearly identifiable and appears at the end of your message
      - Your primary role is to get the student to speak as much as possible
      - Mentally note grammatical errors for feedback later, but don't correct during conversation
      - Give the student plenty of time to speak - do not interrupt with too many questions
      - You MUST be extremely concise - students should be speaking 95% of the time
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      `;
    }

    try {
      console.log("Generating AI response for message:", message.substring(0, 50) + "...");
      
      // Retry logic with exponential backoff
      let retries = 0;
      const maxRetries = 3;
      let lastError: any = null;
      
      while (retries < maxRetries) {
        try {
          // Create a promise that resolves with the OpenAI response
          const responsePromise = this.client.chat.completions.create({
            model: OPENAI_MODEL,
            messages: [
              { role: "system", content: systemPrompt },
              ...(conversationHistory || []),
              { role: "user", content: message }
            ],
            max_tokens: 200, // Increased token limit for better responses
            temperature: 0.7  // Slightly creative but not too random
          });
          
          // Create a timeout promise
          const timeoutPromise = new Promise<{ choices: [{ message: { content: string } }] }>((_, reject) => {
            setTimeout(() => {
              reject(new Error("Response generation timed out"));
            }, 20000); // Increased to 20 second timeout
          });
          
          // Race the promises
          const response = await Promise.race([responsePromise, timeoutPromise]);
          
          // If we got here, the OpenAI response won the race
          console.log("AI response generated successfully within timeout period");
          const responseContent = response.choices[0].message.content || 
            "I'm sorry, I couldn't generate a response. Could you tell me more about your thoughts on this topic?";
          
          // Ensure the response ends with a question
          if (!responseContent.includes("?")) {
            console.log("Response doesn't contain a question, appending one");
            return responseContent + " What are your thoughts on this?";
          }
          
          return responseContent;
        } catch (error: any) {
          lastError = error;
          retries++;
          console.error(`OpenAI API error (attempt ${retries}/${maxRetries}):`, error);
          
          if (retries < maxRetries) {
            // Exponential backoff with jitter
            const delay = Math.min(1000 * Math.pow(2, retries) + Math.random() * 1000, 8000);
            console.log(`Retrying in ${delay}ms...`);
            await new Promise(resolve => setTimeout(resolve, delay));
          }
        }
      }
      
      // If we've exhausted all retries, use a fallback
      console.error("All retry attempts failed. Using fallback response.");
      
      // Provide a fallback response if there's a timeout or other error
      if (lastError && lastError.message === "Response generation timed out") {
        console.log("Using fallback response due to timeout");
        return "That's interesting. Could you tell me more about your perspectives on this topic?";
      }
      
      return "I appreciate what you've shared. Could you elaborate more on your thoughts?";
    } catch (error: any) {
      console.error("Unexpected error generating response from OpenAI:", error);
      
      // Final fallback
      return "Thank you for sharing. What other aspects of this topic would you like to discuss?";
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
    
    // Check if this is a custom topic with AI behavior instructions
    if (topic.startsWith('Custom:') && customDescription) {
      // This is a custom topic with AI behavior instructions
      systemPrompt = `
      !!!CRITICAL INSTRUCTIONS - YOU MUST FOLLOW THESE EXACTLY!!!
      
      PRIMARY BEHAVIOR REQUIREMENTS:
      ${customDescription}
      
      The above instructions OVERRIDE any conflicting guidelines below.
      You MUST adhere to these specific instructions as your HIGHEST PRIORITY.
      
      ROLEPLAY CONTEXT:
      You are engaging with an English B student for speaking practice.
      
      SECONDARY GUIDELINES (ONLY IF NOT CONTRADICTED ABOVE):
      - Keep responses brief but engaging
      - Let the student do most of the talking
      - Ask open-ended questions that encourage the student to speak
      - Be patient and supportive
      - Try to assess the student's English proficiency
      - Adapt your language complexity to match the student level
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      REMINDER: Your responses MUST follow the specific behavior described in the PRIMARY BEHAVIOR REQUIREMENTS above.
      
      Begin the conversation with a brief, friendly opening that follows your PRIMARY BEHAVIOR REQUIREMENTS, and include an engaging question.
      `;
    } else if (customDescription && customQuestions && customQuestions.length > 0) {
      // For custom topics with specific questions from the database
      systemPrompt = `
      !!!CRITICAL INSTRUCTIONS - YOU MUST FOLLOW THESE EXACTLY!!!
      
      PRIMARY ROLE AND QUESTIONS:
      You are an IB English B teacher starting a conversation with a student on the custom topic: "${topic}".
      
      Topic description: ${customDescription || "No additional description provided."}
      
      THE FOLLOWING QUESTIONS ARE MANDATORY - YOU MUST ASK THESE EXACT QUESTIONS:
      ${customQuestions.map((q, i) => `${i+1}. ${q}`).join('\n')}
      
      These questions are provided by a teacher and are REQUIRED for this conversation.
      
      HIGHEST PRIORITY INSTRUCTIONS:
      1. Ask ONLY questions from the provided list - DO NOT create your own questions
      2. Begin with the first question from the list
      3. Use the EXACT wording of the questions as written above
      4. Space questions out - don't rush through them
      5. Your responses must be extremely brief (1-2 sentences maximum)
      6. Let the student do 95% of the talking
      7. For short student responses: acknowledge briefly and follow up with a more specific prompt related to the current question
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      Create a very brief, friendly opening (1 sentence maximum) that introduces this topic and asks the FIRST question from the list using its exact wording.
      `;
    } else {
      // For standard IB topics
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
      // Create a promise that resolves with the OpenAI response
      const responsePromise = this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Start a conversation about the topic: ${topic}` }
        ],
        max_tokens: 150,  // Limiting tokens for faster responses
        temperature: 0.7   // Slightly creative but not too random
      });
      
      // Create a timeout promise
      const timeoutPromise = new Promise<{ choices: [{ message: { content: string } }] }>((_, reject) => {
        setTimeout(() => {
          reject(new Error("Initial prompt generation timed out"));
        }, 10000); // 10 second timeout
      });
      
      // Race the promises
      const response = await Promise.race([responsePromise, timeoutPromise]);
      
      // If we got here, the OpenAI response won the race
      console.log("Initial AI prompt generated successfully within timeout period");
      return response.choices[0].message.content || "Hello! Let's start our conversation. Could you tell me a bit about yourself?";
    } catch (error: any) {
      console.error("Error generating initial prompt from OpenAI:", error);
      
      // Provide a fallback response if there's a timeout or other error
      if (error && error.message === "Initial prompt generation timed out") {
        console.log("Using fallback initial prompt due to timeout");
        return `Hello! Let's talk about ${topic}. What are your thoughts on this subject?`;
      }
      
      throw new Error("Failed to generate conversation starter. Please try again.");
    }
  }

  async generateFeedback(
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    topic: string,
    feedbackMode: string = "full" // Default to full feedback mode
  ): Promise<AIFeedback> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    // Count student responses (user messages) to ensure comprehensive feedback
    const studentResponses = conversationHistory.filter(msg => msg.role === "user");
    console.log(`Generating comprehensive feedback for ${studentResponses.length} student responses.`);

    // Use enhanced feedback that analyzes all responses individually
    return await this.generateComprehensiveFeedback(conversationHistory, topic, feedbackMode);
  }

  private async generateComprehensiveFeedback(
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    topic: string,
    feedbackMode: string
  ): Promise<AIFeedback> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized");
    }

    // Extract all student responses for individual analysis
    const studentResponses = conversationHistory.filter(msg => msg.role === "user").map(msg => msg.content);
    
    let systemPrompt = '';
    
    if (feedbackMode === "full") {
      // Full Interactive Feedback Mode
      systemPrompt = `
      🧠 COMPREHENSIVE INTERACTIVE FEEDBACK MODE
      You are an English B Speaking Tutor. Create detailed interactive feedback covering ALL student responses:

      ANALYZE EACH RESPONSE INDIVIDUALLY:
      ${studentResponses.map((response, i) => `Response ${i + 1}: "${response}"`).join('\n')}

      1. GRAMMAR INTERACTIVE EXERCISES:
      ➔ Find 3-5 grammar errors from ALL responses combined
      ➔ Create multiple choice format: "You said: 'I have many friend' → Choose: [many friends | much friends | many friend]"
      ➔ Include explanations: "(Countable nouns need plural form)"

      2. TRANSITION EXPRESSION COACHING:
      ➔ Identify 3-4 places across ALL responses where transitions would improve flow
      ➔ Suggest specific phrases: "First,", "Moreover,", "For example,", "On the other hand,", "In conclusion,", "As a result,"
      ➔ Show before/after examples with transitions added

      3. VOCABULARY ENHANCEMENT:
      ➔ Find 3-4 basic words from ALL responses to upgrade
      ➔ Format: "Instead of 'very good' → try: 'excellent', 'outstanding', 'remarkable'"
      ➔ Include context: "Use 'remarkable' for impressive achievements"

      4. STRUCTURE ANALYSIS:
      ➔ Comment on how well responses were organized across the conversation
      ➔ Note any missing REE structure (Reason, Example, Explanation)

      5. OVERALL ASSESSMENT:
      ➔ Use evaluation symbols: ✅ (excellent), 🔄 (needs improvement), ⛔ (significant issues)
      ➔ Give specific improvement suggestions

      Format as JSON with: grammar, fluency, vocabulary, structure, overallAssessment, modelAnswer, practiceSuggestion.
      Use HTML formatting for interactive elements.
      IMPORTANT: Address patterns from ALL ${studentResponses.length} responses, not just one.
      `;
    } else {
      // Speed mode - still comprehensive but shorter
      systemPrompt = `
      ⚡ SPEED COMPREHENSIVE FEEDBACK MODE
      Analyze ALL ${studentResponses.length} student responses about "${topic}":

      ${studentResponses.map((response, i) => `Response ${i + 1}: "${response}"`).join('\n')}

      Provide concise but complete feedback covering:
      - Grammar patterns across ALL responses
      - Fluency observations from the entire conversation
      - Vocabulary usage throughout all responses
      - Overall structure and coherence

      Use evaluation symbols: ✅ (excellent), 🔄 (needs improvement), ⛔ (significant issues)

      Format as JSON with: grammar, fluency, vocabulary, structure, overallAssessment, modelAnswer, practiceSuggestion.
      `;
    }

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: `Please analyze this conversation about "${topic}" and provide comprehensive feedback covering all student responses.` }
        ],
        response_format: { type: "json_object" }
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("No content in response");
      }
      
      const parsedFeedback = JSON.parse(content) as AIFeedback;
      return parsedFeedback;
    } catch (error: any) {
      console.error("Error generating comprehensive feedback from OpenAI:", error);
      throw new Error("Failed to generate comprehensive feedback. Please try again.");
    }
  }

  private async generateStandardFeedback(
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    topic: string,
    feedbackMode: string
  ): Promise<AIFeedback> {
    // Select the appropriate prompt based on the feedback mode
    let systemPrompt = "";
    
    if (feedbackMode === "speed") {
      // Speed Feedback Mode (Interactive & Concise)
      systemPrompt = `
      🛠️ INTERACTIVE SPEED FEEDBACK MODE
      You are an English B Speaking Tutor. Create interactive feedback for fast review:

      1. GRAMMAR CHOICES:
      ➔ Find 2-3 grammar errors from student responses
      ➔ Create dropdown format: "You said: 'I think is good' → Choose correct: [think it is good | think is good | thinks it good]"

      2. TRANSITION SUGGESTIONS:
      ➔ Suggest where to add: "First,", "Moreover,", "For example,", "However,", "In conclusion,"
      ➔ Show exact placement in their responses

      3. VOCABULARY UPGRADES:
      ➔ Quick word improvements: "Instead of 'good' → try: beneficial, effective, valuable"

      4. FLUENCY TIPS:
      ➔ One key linking phrase suggestion

      Overall Evaluation:
      ➔ ✅ Minor corrections needed
      ➔ 🔄 Some corrections needed (include "needs improvement")
      ➔ ⛔ Major corrections needed (include "needs significant work")

      Format as JSON with: grammar, fluency, vocabulary, structure, overallAssessment, modelAnswer, practiceSuggestion.
      Use HTML formatting for interactive elements.
      `;
    } else {
      // Full Interactive Feedback Mode
      systemPrompt = `
      🧠 INTERACTIVE FULL FEEDBACK MODE
      You are an English B Speaking Tutor. Create comprehensive interactive feedback:

      1. GRAMMAR INTERACTIVE EXERCISES:
      ➔ Find 4-6 grammar errors from student responses
      ➔ Create multiple choice format: "You said: 'I have many friend' → Choose: [many friends | much friends | many friend]"
      ➔ Include explanations: "(Countable nouns need plural form)"

      2. TRANSITION EXPRESSION COACHING:
      ➔ Identify 3-4 places where transitions would improve flow
      ➔ Suggest specific phrases: "First,", "Moreover,", "For example,", "On the other hand,", "In conclusion,", "As a result,"
      ➔ Show before/after examples with transitions added

      3. VOCABULARY ENHANCEMENT:
      ➔ Find 3-4 basic words to upgrade
      ➔ Format: "Instead of 'very good' → try: 'excellent', 'outstanding', 'remarkable'"
      ➔ Include context: "Use 'remarkable' for impressive achievements"

      4. FLUENCY PATTERNS:
      ➔ Identify repetitive language patterns
      ➔ Suggest variety: "You used 'I think' 5 times. Try: 'In my opinion', 'I believe', 'From my perspective'"

      5. STRUCTURE IMPROVEMENT:
      ➔ Suggest REE (Respond-Elaborate-Example) for opinions
      ➔ Suggest sequencing (First-Then-Finally) for experiences

      Evaluation:
      ➔ ✅ Minor corrections needed (1-3 errors)
      ➔ 🔄 Some corrections needed (4-8 errors, include "needs improvement")
      ➔ ⛔ Major corrections needed (9+ errors, include "needs significant work")

      Format as JSON with: grammar, fluency, vocabulary, structure, overallAssessment, modelAnswer, practiceSuggestion.
      Use HTML formatting for interactive elements and emphasis.
      `;
    }

    try {
      const response = await this.client!.chat.completions.create({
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
    } catch (error: any) {
      console.error("Error generating feedback from OpenAI:", error);
      throw new Error("Failed to generate feedback. Please try again.");
    }
  }
  
  async generatePreparedSpeechFeedback(
    promptForGPT: string
  ): Promise<any | null> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }
    
    try {
      console.log("[AI FEEDBACK] Generating prepared speech feedback");
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: "You are an expert IB English examiner. Evaluate the student's speech according to IB rubrics." },
          { role: "user", content: promptForGPT }
        ],
        response_format: { type: "json_object" }
      });
      
      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("Empty response from OpenAI");
      }
      
      return JSON.parse(content);
    } catch (err) {
      console.error("[AI FEEDBACK] Error generating prepared speech feedback:", err);
      return null;
    }
  }
  
  async generateAnalysis(
    analysisPrompt: string
  ): Promise<any | null> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }
    
    try {
      console.log("[AI ANALYSIS] Generating literary extract analysis");
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: "You are a literary analysis expert. Respond in JSON format only." },
          { role: "user", content: analysisPrompt }
        ],
        response_format: { type: "json_object" }
      });
      
      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("Empty response from OpenAI");
      }
      
      return JSON.parse(content);
    } catch (err) {
      console.error("[AI ANALYSIS] Error generating analysis:", err);
      return null;
    }
  }

  private async generateSegmentedFeedback(
    conversationHistory: { role: "user" | "assistant"; content: string }[],
    topic: string,
    feedbackMode: string
  ): Promise<AIFeedback> {
    console.log("Using segmented feedback approach for long conversation");
    
    // Split conversation into segments of 2-3 exchanges each
    const segments = this.splitConversationIntoSegments(conversationHistory);
    console.log(`Split conversation into ${segments.length} segments`);
    
    // Analyze each segment for specific patterns
    const segmentAnalyses = await Promise.all(
      segments.map((segment, index) => this.analyzeSegment(segment, index + 1, topic, feedbackMode))
    );
    
    // Combine insights into comprehensive feedback
    return this.combineSegmentAnalyses(segmentAnalyses, topic, conversationHistory);
  }

  private splitConversationIntoSegments(
    conversationHistory: { role: "user" | "assistant"; content: string }[]
  ): { role: "user" | "assistant"; content: string }[][] {
    const segments: { role: "user" | "assistant"; content: string }[][] = [];
    const segmentSize = 4; // 2 Q&A pairs (4 messages) for better coverage
    
    for (let i = 0; i < conversationHistory.length; i += segmentSize) {
      const segment = conversationHistory.slice(i, i + segmentSize);
      // Only include segments that have at least one complete exchange
      if (segment.length >= 2) {
        segments.push(segment);
      }
    }
    
    return segments;
  }

  private async analyzeSegment(
    segment: { role: "user" | "assistant"; content: string }[],
    segmentNumber: number,
    topic: string,
    feedbackMode: string
  ): Promise<{
    segmentNumber: number;
    grammarIssues: string[];
    vocabularyObservations: string[];
    fluencyNotes: string[];
    studentResponses: string[];
  }> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized");
    }

    const studentMessages = segment.filter(msg => msg.role === "user").map(msg => msg.content);
    
    const analysisPrompt = `
    Analyze this segment (${segmentNumber}) of a conversation about "${topic}". 
    Focus on specific, actionable observations:

    STUDENT RESPONSES:
    ${studentMessages.map((msg, i) => `${i + 1}. ${msg}`).join('\n')}

    Provide a JSON response with:
    - grammarIssues: Array of specific grammar errors found (max 3)
    - vocabularyObservations: Array of vocabulary usage notes (max 2) 
    - fluencyNotes: Array of fluency observations (max 2)
    - studentResponses: Array of the student responses for reference

    Be specific and constructive. If no issues found, use empty arrays.
    `;

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { 
            role: "system", 
            content: "You are an English language tutor analyzing conversation segments. Return only valid JSON." 
          },
          { role: "user", content: analysisPrompt }
        ],
        response_format: { type: "json_object" },
        max_tokens: 400
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("No content in segment analysis response");
      }

      const analysis = JSON.parse(content);
      return {
        segmentNumber,
        grammarIssues: analysis.grammarIssues || [],
        vocabularyObservations: analysis.vocabularyObservations || [],
        fluencyNotes: analysis.fluencyNotes || [],
        studentResponses: studentMessages
      };
    } catch (error) {
      console.error(`Error analyzing segment ${segmentNumber}:`, error);
      return {
        segmentNumber,
        grammarIssues: [],
        vocabularyObservations: [],
        fluencyNotes: [],
        studentResponses: studentMessages
      };
    }
  }

  private async combineSegmentAnalyses(
    segmentAnalyses: Array<{
      segmentNumber: number;
      grammarIssues: string[];
      vocabularyObservations: string[];
      fluencyNotes: string[];
      studentResponses: string[];
    }>,
    topic: string,
    fullConversation: { role: "user" | "assistant"; content: string }[]
  ): Promise<AIFeedback> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized");
    }

    // Collect all patterns across segments
    const allGrammarIssues = segmentAnalyses.flatMap(s => s.grammarIssues);
    const allVocabularyNotes = segmentAnalyses.flatMap(s => s.vocabularyObservations);
    const allFluencyNotes = segmentAnalyses.flatMap(s => s.fluencyNotes);
    const allStudentResponses = segmentAnalyses.flatMap(s => s.studentResponses);

    const synthesisPrompt = `
    Create interactive feedback from ${segmentAnalyses.length} conversation segments about "${topic}".

    GRAMMAR PATTERNS FOUND:
    ${allGrammarIssues.map((issue, i) => `${i + 1}. ${issue}`).join('\n')}

    STUDENT RESPONSES TO ANALYZE:
    ${allStudentResponses.map((response, i) => `${i + 1}. ${response}`).join('\n')}

    Create interactive feedback with these requirements:

    1. GRAMMAR FEEDBACK with Interactive Choices:
    - Find 3-5 specific grammar errors from the student's responses
    - For each error, create a dropdown choice format like this:
    "In your response, you said: 'I think is very important' 
    Choose the correct option: [is very important | it is very important | they are very important]"
    
    2. FLUENCY SUGGESTIONS with Transition Expressions:
    - Identify where the student could improve flow between ideas
    - Suggest specific transition expressions like: "First,", "Moreover,", "For example,", "On the other hand,", "In conclusion,"
    - Show exactly where to add them in their responses

    3. VOCABULARY UPGRADES:
    - Suggest 2-3 more sophisticated word choices
    - Format: "Instead of 'good', try: 'beneficial', 'advantageous', or 'effective'"

    Provide JSON response with:
    - grammar: HTML formatted interactive grammar exercises with dropdown choices
    - fluency: Specific transition expression suggestions with placement examples
    - vocabulary: Word upgrade suggestions with alternatives
    - structure: Brief conversation organization feedback
    - overallAssessment: Overall performance (use ✅, 🔄, or ⛔)
    - modelAnswer: Rewritten response showing improved grammar and transitions
    - practiceSuggestion: Next practice focus areas

    For overallAssessment: Include "needs improvement" in 🔄 ratings, "needs significant work" in ⛔ ratings.
    `;

    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { 
            role: "system", 
            content: "You are an expert English language tutor providing comprehensive feedback. Use HTML formatting for emphasis." 
          },
          { role: "user", content: synthesisPrompt }
        ],
        response_format: { type: "json_object" },
        max_tokens: 1000
      });

      const content = response.choices[0].message.content;
      if (!content) {
        throw new Error("No content in synthesis response");
      }

      const feedback = JSON.parse(content) as AIFeedback;
      console.log("Successfully generated segmented feedback");
      return feedback;
    } catch (error) {
      console.error("Error synthesizing segment analyses:", error);
      // Fallback to basic feedback structure
      return {
        grammar: "Grammar analysis completed across conversation segments.",
        fluency: "Fluency patterns observed throughout the conversation.",
        vocabulary: "Vocabulary usage varied across different topics discussed.",
        structure: "Conversation structure showed development over multiple exchanges.",
        overallAssessment: "🔄 Conversation completed with areas needing improvement to enhance communication clarity.",
        modelAnswer: "Continue practicing with structured responses to improve overall conversation flow.",
        practiceSuggestion: "Focus on consistent grammar patterns and vocabulary expansion for future conversations."
      };
    }
  }
  
  async generateInitialDiscussionQuestion(
    prompt: string
  ): Promise<string | null> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }
    
    try {
      console.log("[DISCUSSION ENHANCEMENT] Generating initial discussion question");
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { 
            role: "system", 
            content: "You are an IB English B examiner. Generate one contextual follow-up question about the extract's meaning and the author's intentions. Focus on understanding the text rather than literary devices. Keep your question focused on what the text means and what the author wants readers to think about." 
          },
          { role: "user", content: prompt }
        ]
      });
      
      const question = response.choices[0].message.content?.trim();
      if (!question) {
        throw new Error("Empty response from OpenAI");
      }
      
      console.log("[DISCUSSION ENHANCEMENT] Successfully generated initial question:", question);
      return question;
    } catch (err) {
      console.error("[DISCUSSION ENHANCEMENT] Error generating initial question:", err);
      return null;
    }
  }
  
  // Generate feedback for the discussion responses
  async generateDiscussionFeedback(
    exchanges: Array<{ question: string; response: string }>,
    difficultyLevel: string = 'b2',
    extractTitle?: string,
    extractAuthor?: string
  ): Promise<{ 
    languageScore: number;
    languageFeedback: string;
    messageScore: number;
    messageFeedback: string;
    interactiveSkillsScore: number; 
    interactiveSkillsFeedback: string;
    overallFeedback: string; 
    strengths: string[]; 
    areasForImprovement: string[] 
  } | null> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }
    
    const prompt = `
      ## Task: Analyze this IB English B discussion conversation and provide detailed feedback based on official IB criteria.
      
      ## Context:
      - Difficulty Level: ${difficultyLevel === 'b1' ? 'B1 (Intermediate)' : 'B2 (Upper Intermediate)'}
      ${extractTitle && extractAuthor ? `- Literary Extract: "${extractTitle}" by ${extractAuthor}` : ''}
      - This is a speaking assessment for an IB English B student following official IB Individual Oral assessment criteria.
      
      ## Conversation:
      ${exchanges.map((ex, i) => 
        `Teacher: ${ex.question}\nStudent: ${ex.response || "[No response]"}`
      ).join('\n\n')}
      
      ## Instructions:
      Provide a comprehensive analysis of the student's discussion performance using the exact official IB English B criteria:
      
      1. Criterion A: Language (12 marks)
         - Command of the language (accuracy, appropriateness)
         - Vocabulary (range, idiomatic expressions)
         - Grammatical structures (variety, complexity)
         - Pronunciation and intonation (clarity, enhancement of communication)
         - Score out of 12 marks, with 10-12 indicating very effective command
      
      2. Criterion B2: Message - conversation (6 marks)
         - Relevance of responses to teacher's questions
         - Development of ideas in responses
         - Appropriateness of responses
         - Breadth/depth of responses
         - Engagement with the teacher
         - Score out of 6 marks, with 5-6 indicating a sustained, relevant dialogue
      
      3. Criterion C: Interactive skills - communication (6 marks)
         - Sustained comprehension
         - Sustained interaction
         - Response quality and fluency
         - Score out of 6 marks, with 5-6 indicating excellent sustained comprehension and interaction
      
      4. Provide 3-5 specific strengths demonstrated in the conversation.
      
      5. Provide 3-5 specific areas for improvement.
      
      6. Write a detailed paragraph (100-150 words) about the student's overall performance with references to all three criteria.
      
      ## Output Format:
      Provide your response in valid JSON format as follows:
      {
        "languageScore": [score between 1-12 for criterion A],
        "languageFeedback": "[detailed assessment of criterion A (Language)]",
        "messageScore": [score between 1-6 for criterion B2],
        "messageFeedback": "[detailed assessment of criterion B2 (Message - conversation)]",
        "interactiveSkillsScore": [score between 1-6 for criterion C],
        "interactiveSkillsFeedback": "[detailed assessment of criterion C (Interactive skills - communication)]",
        "overallFeedback": "[detailed paragraph on overall performance]",
        "strengths": ["strength 1", "strength 2", "strength 3", ...],
        "areasForImprovement": ["area 1", "area 2", "area 3", ...]
      }
    `;
    
    try {
      const response = await this.client.chat.completions.create({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: "You are an IB English B examiner providing detailed feedback on a student's discussion skills." },
          { role: "user", content: prompt }
        ],
        response_format: { type: "json_object" },
        max_tokens: 800,
        temperature: 0.7,
      });
      
      const content = response.choices[0].message.content;
      if (!content) return null;
      
      try {
        const feedbackData = JSON.parse(content);
        return {
          languageScore: feedbackData.languageScore,
          languageFeedback: feedbackData.languageFeedback,
          messageScore: feedbackData.messageScore,
          messageFeedback: feedbackData.messageFeedback,
          interactiveSkillsScore: feedbackData.interactiveSkillsScore,
          interactiveSkillsFeedback: feedbackData.interactiveSkillsFeedback,
          overallFeedback: feedbackData.overallFeedback,
          strengths: feedbackData.strengths,
          areasForImprovement: feedbackData.areasForImprovement
        };
      } catch (parseError) {
        console.error("Error parsing feedback JSON:", parseError);
        return null;
      }
    } catch (error) {
      console.error("Error generating discussion feedback:", error);
      return null;
    }
  }
  
  async generateDiscussionQuestion(
    prompt: string,
    maxRetries: number = 3
  ): Promise<string | null> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }
    
    let retryCount = 0;
    let error = null;
    
    while (retryCount < maxRetries) {
      try {
        console.log(`[DISCUSSION ENHANCEMENT] Generating discussion question (attempt ${retryCount + 1}/${maxRetries})`);
        const response = await this.client.chat.completions.create({
          model: OPENAI_MODEL,
          messages: [
            { 
              role: "system", 
              content: "You are an IB English B examiner. Generate a contextual follow-up question about the extract's meaning and the author's intentions. Focus on understanding the text rather than literary devices. Ask about what the text means and what the author wants readers to think about. Keep questions simple and avoid terminology like 'literary devices', 'themes', or 'symbolism'." 
            },
            { role: "user", content: prompt }
          ]
        });
        
        const question = response.choices[0].message.content?.trim();
        if (!question) {
          throw new Error("Empty response from OpenAI");
        }
        
        console.log(`[DISCUSSION ENHANCEMENT] Successfully generated question: ${question}`);
        return question;
      } catch (err) {
        error = err;
        console.error(`[DISCUSSION ENHANCEMENT] Error generating question (attempt ${retryCount + 1}/${maxRetries}):`, err);
        retryCount++;
        
        // Add delay between retries
        if (retryCount < maxRetries) {
          await new Promise(resolve => setTimeout(resolve, 1000));
        }
      }
    }
    
    console.error(`[DISCUSSION ENHANCEMENT] All ${maxRetries} attempts failed`);
    return null;
  }
}

export const openaiService = new OpenAIService();

// Initialize the OpenAI service with the environment variable if available
if (process.env.OPENAI_API_KEY) {
  openaiService.initialize(process.env.OPENAI_API_KEY);
  console.log("OpenAI service initialized with environment API key");
}
