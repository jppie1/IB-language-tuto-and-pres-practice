import React, { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { CheckCircle, XCircle, AlertCircle } from 'lucide-react';

interface GrammarExercise {
  id: string;
  originalText: string;
  choices: string[];
  correctAnswer: string;
  explanation?: string;
}

interface TransitionSuggestion {
  id: string;
  originalText: string;
  improvedText: string;
  transitionPhrase: string;
  placement: string;
}

interface VocabularyUpgrade {
  id: string;
  originalWord: string;
  alternatives: string[];
  context?: string;
}

interface InteractiveFeedbackProps {
  feedback: {
    grammar: string;
    fluency: string;
    vocabulary: string;
    structure: string;
    overallAssessment: string;
    modelAnswer: string;
    practiceSuggestion: string;
  };
}

export default function InteractiveFeedback({ feedback }: InteractiveFeedbackProps) {
  const [grammarAnswers, setGrammarAnswers] = useState<Record<string, string>>({});
  const [showResults, setShowResults] = useState(false);

  // Parse grammar exercises from feedback text
  const parseGrammarExercises = (grammarText: string): GrammarExercise[] => {
    const exercises: GrammarExercise[] = [];
    
    try {
      // Try to parse as JSON first (new format)
      const grammarData = JSON.parse(grammarText);
      
      if (grammarData.errors && Array.isArray(grammarData.errors)) {
        grammarData.errors.forEach((error: any, index: number) => {
          exercises.push({
            id: `grammar-${index}`,
            originalText: error.incorrect || '',
            choices: error.options || [],
            correctAnswer: error.options?.[0] || '',
            explanation: error.explanation || "Grammar correction needed"
          });
        });
      }
    } catch (jsonError) {
      // Fallback to text parsing for old format
      const exercisePattern = /You said: ['"]([^'"]+)['"].*?Choose.*?\[([^\]]+)\]/g;
      let match;
      let id = 0;

      while ((match = exercisePattern.exec(grammarText)) !== null) {
        const originalText = match[1];
        const choicesText = match[2];
        const choices = choicesText.split('|').map(choice => choice.trim());
        
        exercises.push({
          id: `grammar-${id++}`,
          originalText,
          choices,
          correctAnswer: choices[1] || choices[0],
          explanation: "Grammar correction needed"
        });
      }
    }

    return exercises;
  };

  // Parse transition suggestions
  const parseTransitionSuggestions = (fluencyText: string): TransitionSuggestion[] => {
    const suggestions: TransitionSuggestion[] = [];
    
    try {
      // Try to parse as JSON first
      const fluencyData = JSON.parse(fluencyText);
      
      if (fluencyData.transitions && Array.isArray(fluencyData.transitions)) {
        fluencyData.transitions.forEach((transition: any, index: number) => {
          suggestions.push({
            id: `transition-${index}`,
            originalText: transition.before || '',
            improvedText: transition.after || '',
            transitionPhrase: transition.phrase || '',
            placement: transition.placement || 'beginning'
          });
        });
      }
    } catch (jsonError) {
      // Fallback to text parsing
      const transitionWords = ["First", "Moreover", "For example", "However", "In conclusion", "As a result", "On the other hand"];
      
      transitionWords.forEach((word, index) => {
        if (fluencyText.includes(word)) {
          suggestions.push({
            id: `transition-${index}`,
            originalText: "Your response could be improved",
            improvedText: `${word}, your response flows better`,
            transitionPhrase: word,
            placement: "At the beginning of sentences"
          });
        }
      });
    }

    return suggestions;
  };

  // Parse vocabulary upgrades
  const parseVocabularyUpgrades = (vocabularyText: string): VocabularyUpgrade[] => {
    const upgrades: VocabularyUpgrade[] = [];
    
    try {
      // Try to parse as JSON first
      const vocabularyData = JSON.parse(vocabularyText);
      
      if (vocabularyData.upgrades && Array.isArray(vocabularyData.upgrades)) {
        vocabularyData.upgrades.forEach((upgrade: any, index: number) => {
          upgrades.push({
            id: `vocab-${index}`,
            originalWord: upgrade.original || '',
            alternatives: upgrade.alternatives || [],
            context: upgrade.context || 'Use in formal contexts'
          });
        });
      }
    } catch (jsonError) {
      // Fallback to text parsing
      const upgradePattern = /Instead of ['"]([^'"]+)['"].*?try[:\s]+([^.]+)/g;
      let match;
      let id = 0;

      while ((match = upgradePattern.exec(vocabularyText)) !== null) {
        const originalWord = match[1];
        const alternativesText = match[2];
        const alternatives = alternativesText.split(/,|→/).map(alt => alt.trim().replace(/['"]/g, ''));
        
        upgrades.push({
          id: `vocab-${id++}`,
          originalWord,
          alternatives: alternatives.filter(alt => alt.length > 0),
          context: "Use in formal contexts"
        });
      }
    }

    return upgrades;
  };

  const grammarExercises = parseGrammarExercises(feedback.grammar);
  const transitionSuggestions = parseTransitionSuggestions(feedback.fluency);
  const vocabularyUpgrades = parseVocabularyUpgrades(feedback.vocabulary);

  const handleGrammarAnswer = (exerciseId: string, answer: string) => {
    setGrammarAnswers(prev => ({
      ...prev,
      [exerciseId]: answer
    }));
  };

  const checkAnswers = () => {
    setShowResults(true);
  };

  const getOverallIcon = () => {
    if (feedback.overallAssessment.includes('✅')) return <CheckCircle className="h-5 w-5 text-green-500" />;
    if (feedback.overallAssessment.includes('🔄')) return <AlertCircle className="h-5 w-5 text-yellow-500" />;
    if (feedback.overallAssessment.includes('⛔')) return <XCircle className="h-5 w-5 text-red-500" />;
    return <AlertCircle className="h-5 w-5 text-blue-500" />;
  };

  return (
    <div className="space-y-6">
      {/* Overall Assessment */}
      <Card className="border-t-4 border-t-primary">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            {getOverallIcon()}
            Overall Performance
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div dangerouslySetInnerHTML={{ __html: feedback.overallAssessment }} />
        </CardContent>
      </Card>

      {/* Interactive Grammar Exercises */}
      {grammarExercises.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-orange-700">🔧 Grammar Practice</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {grammarExercises.map((exercise) => (
              <div key={exercise.id} className="p-4 border rounded-lg bg-orange-50">
                <p className="mb-3">
                  <span className="font-medium">You said:</span> 
                  <span className="italic text-red-600 mx-2">"{exercise.originalText}"</span>
                </p>
                
                <div className="mb-3">
                  <label className="block text-sm font-medium mb-2">Choose the correct option:</label>
                  <Select
                    value={grammarAnswers[exercise.id] || ""}
                    onValueChange={(value) => handleGrammarAnswer(exercise.id, value)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select the correct grammar..." />
                    </SelectTrigger>
                    <SelectContent>
                      {exercise.choices.map((choice, index) => (
                        <SelectItem key={index} value={choice}>
                          {choice}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {showResults && grammarAnswers[exercise.id] && (
                  <div className="mt-2">
                    {grammarAnswers[exercise.id] === exercise.correctAnswer ? (
                      <Badge variant="default" className="bg-green-100 text-green-800">
                        ✓ Correct!
                      </Badge>
                    ) : (
                      <Badge variant="destructive">
                        ✗ Try again. Correct answer: {exercise.correctAnswer}
                      </Badge>
                    )}
                    {exercise.explanation && (
                      <p className="text-sm text-gray-600 mt-1">{exercise.explanation}</p>
                    )}
                  </div>
                )}
              </div>
            ))}

            {!showResults && grammarExercises.length > 0 && (
              <Button onClick={checkAnswers} className="w-full">
                Check My Answers
              </Button>
            )}
          </CardContent>
        </Card>
      )}

      {/* Transition Suggestions */}
      {transitionSuggestions.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-blue-700">🔗 Fluency with Transitions</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="p-4 border rounded-lg bg-blue-50">
              <h4 className="font-medium mb-3">Try these transition expressions:</h4>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2 mb-4">
                {["First,", "Moreover,", "For example,", "However,", "In conclusion,", "As a result,"].map((transition) => (
                  <Badge key={transition} variant="outline" className="bg-white">
                    {transition}
                  </Badge>
                ))}
              </div>
              
              {transitionSuggestions.map((suggestion) => (
                <div key={suggestion.id} className="mb-3">
                  <p className="text-sm">
                    <span className="font-medium">Before:</span> {suggestion.originalText}
                  </p>
                  <p className="text-sm text-blue-700">
                    <span className="font-medium">After:</span> {suggestion.improvedText}
                  </p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Vocabulary Upgrades */}
      {vocabularyUpgrades.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-purple-700">📚 Vocabulary Enhancement</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {vocabularyUpgrades.map((upgrade) => (
              <div key={upgrade.id} className="p-4 border rounded-lg bg-purple-50">
                <p className="mb-2">
                  <span className="font-medium">Instead of:</span>
                  <span className="bg-yellow-200 px-2 py-1 rounded mx-2">"{upgrade.originalWord}"</span>
                </p>
                <p className="mb-2">
                  <span className="font-medium">Try:</span>
                </p>
                <div className="flex flex-wrap gap-2 mb-2">
                  {upgrade.alternatives.map((alt, index) => (
                    <Badge key={index} variant="secondary" className="bg-purple-100 text-purple-800">
                      {alt}
                    </Badge>
                  ))}
                </div>
                {upgrade.context && (
                  <p className="text-sm text-gray-600">{upgrade.context}</p>
                )}
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Model Answer */}
      <Card>
        <CardHeader>
          <CardTitle className="text-green-700">✨ Model Answer</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="p-4 border rounded-lg bg-green-50">
            <div dangerouslySetInnerHTML={{ __html: feedback.modelAnswer }} />
          </div>
        </CardContent>
      </Card>

      {/* Practice Suggestions */}
      <Card>
        <CardHeader>
          <CardTitle className="text-indigo-700">🎯 Next Steps</CardTitle>
        </CardHeader>
        <CardContent>
          <div dangerouslySetInnerHTML={{ __html: feedback.practiceSuggestion }} />
        </CardContent>
      </Card>
    </div>
  );
}