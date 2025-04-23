import { Button } from "@/components/ui/button";
import { Download, Plus } from "lucide-react";

interface FeedbackData {
  id: number;
  sessionId: number;
  grammar: string;
  fluency: string;
  vocabulary: string;
  structure: string;
  overallAssessment: string;
  modelAnswer: string;
  practiceSuggestion?: string;
  timestamp: Date;
}

interface FeedbackSectionProps {
  feedback: FeedbackData | null;
  sessionDuration: string;
  transcript: string;
  onStartNewSession: () => void;
  onTryAgain?: () => void;
  isRetry?: boolean;
  previousFeedback?: FeedbackData | null;
}

export default function FeedbackSection({
  feedback,
  sessionDuration,
  transcript,
  onStartNewSession,
  onTryAgain,
  isRetry = false,
  previousFeedback = null
}: FeedbackSectionProps) {
  
  const downloadTranscript = () => {
    const element = document.createElement("a");
    const file = new Blob([transcript.replace(/<[^>]*>/g, '')], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `transcript_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  const downloadFeedback = () => {
    if (!feedback) return;
    
    let feedbackText = `
Session Feedback - ${new Date().toISOString().slice(0, 10)}
Duration: ${sessionDuration}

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
`;

    // Add practice suggestion if available
    if (feedback.practiceSuggestion && typeof feedback.practiceSuggestion === 'string') {
      feedbackText += `
PRACTICE SUGGESTION
${feedback.practiceSuggestion}
`;
    }
    
    feedbackText = feedbackText.trim();
    
    const element = document.createElement("a");
    const file = new Blob([feedbackText], { type: 'text/plain' });
    element.href = URL.createObjectURL(file);
    element.download = `feedback_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
  };

  if (!feedback) {
    return (
      <div className="bg-white rounded-lg shadow-md p-6">
        <div className="text-center py-8">
          <h2 className="text-xl font-semibold mb-4">Generating Feedback...</h2>
          <div className="animate-spin h-8 w-8 border-4 border-primary-500 border-t-transparent rounded-full mx-auto"></div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-white rounded-lg shadow-md">
      <div className="p-6 border-b border-secondary-200">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-semibold text-secondary-900">Session Feedback</h2>
          <span className="text-sm text-secondary-600">Session duration: <span id="sessionDuration">{sessionDuration}</span></span>
        </div>
      </div>
      
      <div className="p-6">
        <div className="space-y-8">
          {/* Overall Assessment */}
          <div>
            <h3 className="text-lg font-medium text-secondary-900 mb-4">Overall Assessment</h3>
            <p className="text-secondary-700">
              {feedback.overallAssessment || 'No assessment provided.'}
            </p>
          </div>
          
          {/* Detailed Feedback */}
          <div>
            <h3 className="text-lg font-medium text-secondary-900 mb-4">Detailed Feedback</h3>
            
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* Grammar */}
              <div className="bg-secondary-50 p-4 rounded-lg">
                <h4 className="font-medium text-secondary-900 mb-2 flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary-600 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                  Grammar
                </h4>
                <div className="text-sm text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.grammar || 'No grammar feedback available.').replace(/\n/g, '<br />') }} />
              </div>
              
              {/* Fluency */}
              <div className="bg-secondary-50 p-4 rounded-lg">
                <h4 className="font-medium text-secondary-900 mb-2 flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary-600 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4" />
                  </svg>
                  Fluency
                </h4>
                <div className="text-sm text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.fluency || 'No fluency feedback available.').replace(/\n/g, '<br />') }} />
              </div>
              
              {/* Vocabulary */}
              <div className="bg-secondary-50 p-4 rounded-lg">
                <h4 className="font-medium text-secondary-900 mb-2 flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary-600 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3" />
                  </svg>
                  Vocabulary
                </h4>
                <div className="text-sm text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.vocabulary || 'No vocabulary feedback available.').replace(/\n/g, '<br />') }} />
              </div>
              
              {/* Structure (REE) */}
              <div className="bg-secondary-50 p-4 rounded-lg">
                <h4 className="font-medium text-secondary-900 mb-2 flex items-center">
                  <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 text-primary-600 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
                  </svg>
                  Structure (REE)
                </h4>
                <div className="text-sm text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.structure || 'No structure feedback available.').replace(/\n/g, '<br />') }} />
              </div>
            </div>
          </div>
          
          {/* Model Answer */}
          <div>
            <h3 className="text-lg font-medium text-secondary-900 mb-4">Model Answer Example</h3>
            <div className="bg-secondary-50 p-4 rounded-lg">
              <div className="text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.modelAnswer || 'No model answer available.').replace(/\n/g, '<br />') }} />
            </div>
          </div>
          
          {/* Practice Suggestion */}
          {feedback.practiceSuggestion && typeof feedback.practiceSuggestion === 'string' && (
            <div>
              <h3 className="text-lg font-medium text-secondary-900 mb-4">Practice Suggestion</h3>
              <div className="bg-primary-50 p-4 rounded-lg border-l-4 border-primary-500">
                <div className="text-secondary-700" dangerouslySetInnerHTML={{ __html: (feedback.practiceSuggestion || 'No practice suggestions available.').replace(/\n/g, '<br />') }} />
              </div>
            </div>
          )}
          
          {/* Improvement Comparison - Only show for retry attempts */}
          {isRetry && previousFeedback && (
            <div>
              <h3 className="text-lg font-medium text-secondary-900 mb-4">
                <span className="text-primary-600">Improvement Analysis</span>
              </h3>
              <div className="bg-green-50 p-4 rounded-lg border-l-4 border-green-500">
                <h4 className="font-medium text-green-800 mb-2">Areas of Improvement</h4>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                  <div>
                    <h5 className="font-medium text-secondary-900 mb-1">Previous Issues:</h5>
                    <ul className="list-disc list-inside text-sm text-secondary-700">
                      {previousFeedback && previousFeedback.grammar && typeof previousFeedback.grammar === 'string' ? (
                        // If there are error lines, display them
                        previousFeedback.grammar.split('\n')
                          .filter(line => line && line.includes('Error:'))
                          .slice(0, 3)
                          .map((line, i) => (
                            <li key={`prev-error-${i}`} className="text-red-600">
                              {line.replace('• Error:', '').split('Correction:')[0].trim()}
                            </li>
                          ))
                      ) : (
                        // Otherwise, display a default message
                        <li className="text-secondary-500">No specific errors identified in previous attempt</li>
                      )}
                    </ul>
                  </div>
                  <div>
                    <h5 className="font-medium text-secondary-900 mb-1">Current Strengths:</h5>
                    <div className="text-sm text-green-700">
                      {feedback && feedback.grammar && typeof feedback.grammar === 'string' ? (
                        // Try to extract strengths from feedback
                        feedback.grammar.split('\n')
                          .find(line => line && line.includes('Strengths:'))
                          ?.replace('Strengths:', '')
                          .trim() || 'Good progress on your grammar skills'
                      ) : (
                        // Fallback message
                        'Continue practicing to improve your skills'
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
          
          {/* Action Buttons */}
          <div className="flex flex-wrap justify-end gap-3">
            <Button
              id="downloadTranscriptBtn"
              onClick={downloadTranscript}
              variant="outline"
              className="inline-flex items-center px-3 py-2 border border-secondary-300 shadow-sm text-sm font-medium rounded-md text-secondary-700 bg-white hover:bg-secondary-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <Download className="h-4 w-4 mr-1" />
              Download Transcript
            </Button>
            <Button
              id="downloadFeedbackBtn"
              onClick={downloadFeedback}
              variant="outline"
              className="inline-flex items-center px-3 py-2 border border-secondary-300 shadow-sm text-sm font-medium rounded-md text-secondary-700 bg-white hover:bg-secondary-50 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <Download className="h-4 w-4 mr-1" />
              Download Feedback
            </Button>
            
            {onTryAgain && !isRetry && (
              <Button
                id="tryAgainBtn"
                onClick={onTryAgain}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-secondary-600 hover:bg-secondary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-secondary-500"
              >
                <svg xmlns="http://www.w3.org/2000/svg" className="h-5 w-5 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Try Again (Same Topic)
              </Button>
            )}
            
            <Button
              id="startNewSessionBtn"
              onClick={onStartNewSession}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-primary-600 hover:bg-primary-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-primary-500"
            >
              <Plus className="h-5 w-5 mr-2" />
              Start New Session
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
