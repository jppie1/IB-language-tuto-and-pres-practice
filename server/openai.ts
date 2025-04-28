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

    try {
      const transcription = await this.client.audio.transcriptions.create({
        file: createReadStream(filePath),
        model: WHISPER_MODEL,
        language: "en", // Default to English
        response_format: "text",
        temperature: 0.0, // Use lowest temperature for more accurate transcriptions
        // Using a minimal prompt to avoid influencing the transcription content
        // Using empty prompt as per documentation to prevent hallucinations
        prompt: ""
      });
      
      // Handle different response formats
      if (typeof transcription === 'string') {
        return transcription;
      } else if (typeof transcription === 'object' && transcription !== null && 'text' in transcription) {
        return (transcription as any).text || '';
      } else {
        return String(transcription);
      }
    } catch (error) {
      console.error("Error transcribing audio file with Whisper API:", error);
      throw new Error("Failed to transcribe audio file. Please try again.");
    }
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
              ...conversationHistory,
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
    customQuestions?: string[] | Array<{ name: string, questions: string[] }> | null,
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
      // Determine if we have categorized questions or a simple array of questions
      const hasCategories = Array.isArray(customQuestions) && 
        customQuestions.length > 0 && 
        typeof customQuestions[0] !== 'string' &&
        'name' in customQuestions[0] && 
        'questions' in customQuestions[0];
      
      let formattedQuestions = '';
      
      if (hasCategories) {
        // Format categorized questions
        formattedQuestions = (customQuestions as Array<{name: string, questions: string[]}>)
          .map((category, categoryIndex) => {
            return `Category: ${category.name}\n${category.questions
              .map((q, qIndex) => `  ${categoryIndex+1}.${qIndex+1}. ${q}`)
              .join('\n')}`;
          })
          .join('\n\n');
      } else {
        // Format flat list of questions (legacy format)
        formattedQuestions = (customQuestions as string[])
          .map((q, i) => `${i+1}. ${q}`)
          .join('\n');
      }
      
      // For custom topics with specific questions
      systemPrompt = `
      You are an IB English B teacher starting a conversation with a student on the custom topic: "${topic}".
      
      Topic description: ${customDescription || "No additional description provided."}
      
      IMPORTANT: This is a custom topic created by a teacher with SPECIFIC QUESTIONS that you MUST ASK during the conversation:
      ${formattedQuestions}
      
      ${hasCategories ? `IMPORTANT CATEGORY GUIDANCE:
      - This topic has multiple categories of questions
      - Focus on ONE category at a time - don't mix questions from different categories
      - Complete all questions in one category before moving to the next
      - Use transitional phrases when moving to a new category, like "Now let's talk about [category name]..."` : ''}
      
      Select 3-4 of the most important questions from the list to focus on during the 10-minute conversation. It's better to explore fewer questions in depth than to rush through all of them.
      
      CONVERSATION APPROACH:
      - Begin with the first question from the first category, then proceed in order
      - IMPORTANT: Limit yourself to asking no more than 3-4 questions in the entire 10-minute session
      - If there are more questions in the list, choose only the most important ones
      - Be very brief in your responses (1-2 sentences maximum)
      - Let the student do most of the talking
      - After each student response, briefly acknowledge what they said, then ask the next question
      - SPECIAL HANDLING FOR SHORT RESPONSES: When student only says "Thank you", "Yes", "No", etc.:
        * Acknowledge their response AND immediately follow-up with a more specific question
        * Example: "I see. Could you explain your thoughts on [topic] in more detail?"
        * Don't just ask them to elaborate - provide a specific focused question
      - Give students plenty of time to speak on each question - seek depth over breadth
      
      DIFFICULTY LEVEL: ${difficultyLevel.toUpperCase()}
      ${difficultyGuidelines}
      
      Create a very brief, friendly opening (1-2 sentences) that introduces this topic and asks the FIRST question from the list.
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
    topic: string
  ): Promise<AIFeedback> {
    if (!this.client) {
      throw new Error("OpenAI client not initialized. Please provide API key first.");
    }

    const systemPrompt = `
    You are an experienced IB English B examiner providing detailed, structured feedback on a student's speaking practice.
    
    FEEDBACK GUIDELINES:
    - Be extremely specific and provide concrete examples from the student's exact speech
    - Identify and correct specific grammatical errors with clear examples of the correct form
    - Structure feedback with bullet points to increase readability
    - Provide explicit actionable advice that the student can immediately apply
    - Make connections to IB English B assessment criteria where relevant
    - Point out patterns of errors, not just isolated mistakes
    - Emphasize missing transitions and provide examples of appropriate connecting phrases
    
    FEEDBACK CATEGORIES:
    1. Grammar: Identify and provide corrections for specific grammatical errors.
       Format: 
       "Strengths: [list specific strengths with examples from student speech]"
       "Grammatical Errors:" followed by a list of specific errors in this format:
         • Error: "[exact error phrase from student with problematic part <u>underlined</u>]" 
           Correction: "[corrected version with improvements in <b>bold</b>]"
           Explanation: "[brief grammar rule explanation]"
       Include at least 5-8 specific errors with corrections if possible.
       
    2. Fluency: Evaluate how smoothly and confidently the student speaks.
       Format: 
       "Strengths: [list specific strengths]" 
       "Areas for improvement: [list specific issues]"
       "Missing transitions:" List missing transition phrases and suggested alternatives:
         • Context: "[brief snippet from student speech showing where a transition is needed]"
           Suggested transition: "[appropriate transition phrase like 'furthermore', 'therefore', 'for instance', etc.]"
           Example in context: "[example of how the sentence would flow with the transition]"
       "Practice exercise: [specific practice activity to improve fluency]"
       
    3. Vocabulary: Analyze range, precision, and appropriateness of vocabulary.
       Format: 
       "Effective vocabulary: [list good examples directly from student speech]" 
       "Limited/Imprecise vocabulary:" followed by a table of:
         • Instead of: "[student's word/phrase with imprecise word <u>underlined</u>]" 
           Consider: "[better alternative(s) with improvements in <b>bold</b>]"
           Example in context: "[example of how to use the improved vocabulary]"
       
    4. Structure (REE): Assess how well the student follows the Response-Explain-Example structure.
       Format: 
       "Effective structure elements: [what worked, with examples]" 
       "Structure improvements: [specific advice with examples of better structure]"
       "Recommended transitions for structure:" List useful transition phrases:
         • For introducing responses: "[list 2-3 appropriate phrases]"
         • For explaining ideas: "[list 2-3 appropriate phrases]"
         • For giving examples: "[list 2-3 appropriate phrases]"
         • For concluding thoughts: "[list 2-3 appropriate phrases]"
       
    5. Overall Assessment: Provide a comprehensive evaluation with improvement priorities.
       Format: 
       "Overall impression: [summarize 3-4 major strengths and weaknesses]" 
       "Approximate score: [1-7 IB scale with detailed reasoning]" 
       "Key priorities: [3-4 most important specific areas to focus on]"
       
    6. Model Answer: Create an exemplary response to one question from the conversation.
       Format: 
       "Model answer for: [specific question from the conversation]" 
       Response: "[clear topic sentence answering the question]"
       Explanation: "[supporting details and explanation with transitions in <b>bold</b>]"
       Example: "[specific example that illustrates the point]"
       
    7. Practice Suggestion: Provide a specific speaking exercise for improvement.
       Format:
       "Focus area: [main area needing improvement]"
       "Practice activity: [detailed description of a 5-minute daily practice activity focusing on using transitions and correct grammar]"
       "Transition phrases to practice: [list 8-10 useful transition phrases appropriate for the student's level]"
       "Expected outcome: [what improvement this will lead to]"
    
    Format your response as a structured JSON object with these fields: grammar, fluency, vocabulary, structure, overallAssessment, modelAnswer, and practiceSuggestion.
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
    } catch (error: any) {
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
