import SimpleRecorderTest from "@/components/SimpleRecorderTest";

export default function RecorderTestPage() {
  return (
    <div className="container py-8 max-w-4xl mx-auto">
      <h1 className="text-2xl font-bold mb-6">Audio Recorder Test Page</h1>
      <p className="mb-6 text-muted-foreground">
        This page allows you to test the audio recording functionality directly without the complexity of the conversation flow.
      </p>
      
      <SimpleRecorderTest />
    </div>
  );
}