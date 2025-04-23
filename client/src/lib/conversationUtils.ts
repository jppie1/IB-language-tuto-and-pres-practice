// Helper functions for conversation formatting and time calculations

interface Message {
  id: number;
  content: string;
  isAI: boolean;
  timestamp: Date;
}

interface Feedback {
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
}

/**
 * Formats a list of messages into HTML for the transcript display
 */
export function formatTranscript(messages: Message[]): string {
  let html = '';
  
  for (const message of messages) {
    const role = message.isAI ? 'AI Teacher' : 'You';
    html += `<p class="text-sm mb-2"><strong>${role}:</strong> ${message.content}</p>`;
  }
  
  return html;
}

/**
 * Format seconds into mm:ss time format
 */
export function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
}

/**
 * Build HTML for transcript feedback preview
 */
export function buildTranscriptFeedback(feedback: Feedback | null): string {
  if (!feedback) {
    return '<p class="text-sm text-secondary-500">No feedback available yet. Complete your conversation to receive detailed feedback.</p>';
  }
  
  return `
    <div>
      <h3 class="text-md font-semibold mb-2">Grammar</h3>
      <p class="text-sm text-secondary-700">${formatFeedbackSection(feedback.grammar)}</p>
    </div>
    <div>
      <h3 class="text-md font-semibold mb-2">Fluency</h3>
      <p class="text-sm text-secondary-700">${formatFeedbackSection(feedback.fluency)}</p>
    </div>
    <div>
      <h3 class="text-md font-semibold mb-2">Vocabulary</h3>
      <p class="text-sm text-secondary-700">${formatFeedbackSection(feedback.vocabulary)}</p>
    </div>
    <div>
      <h3 class="text-md font-semibold mb-2">Structure (REE)</h3>
      <p class="text-sm text-secondary-700">${formatFeedbackSection(feedback.structure)}</p>
    </div>
  `;
}

/**
 * Helper to format feedback sections, truncating if needed for preview
 */
function formatFeedbackSection(text: string | undefined | null): string {
  // Handle null or undefined text
  if (!text) {
    return 'Not available';
  }
  
  // For preview purposes, we'll truncate long sections
  const maxLength = 150;
  
  if (text.length <= maxLength) {
    return text;
  }
  
  return text.substring(0, maxLength) + '...';
}

/**
 * Download transcript as text file
 */
export function downloadTranscript(messages: Message[]): void {
  const text = messages.map(msg => {
    const role = msg.isAI ? 'AI Teacher' : 'You';
    return `${role}: ${msg.content}`;
  }).join('\n\n');
  
  const element = document.createElement('a');
  const file = new Blob([text], { type: 'text/plain' });
  element.href = URL.createObjectURL(file);
  element.download = `transcript_${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
}

/**
 * Download feedback as text file
 */
export function downloadFeedback(feedback: Feedback, duration: string): void {
  if (!feedback) return;
  
  const text = `
Session Feedback - ${new Date().toISOString().slice(0, 10)}
Duration: ${duration || '00:00'}

OVERALL ASSESSMENT
${feedback.overallAssessment || 'No assessment provided.'}

GRAMMAR
${feedback.grammar || 'No grammar feedback provided.'}

FLUENCY
${feedback.fluency || 'No fluency feedback provided.'}

VOCABULARY
${feedback.vocabulary || 'No vocabulary feedback provided.'}

STRUCTURE (REE)
${feedback.structure || 'No structure feedback provided.'}

MODEL ANSWER
${feedback.modelAnswer || 'No model answer provided.'}
  `.trim();
  
  const element = document.createElement('a');
  const file = new Blob([text], { type: 'text/plain' });
  element.href = URL.createObjectURL(file);
  element.download = `feedback_${new Date().toISOString().slice(0, 10)}.txt`;
  document.body.appendChild(element);
  element.click();
  document.body.removeChild(element);
}
