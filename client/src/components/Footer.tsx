export default function Footer() {
  return (
    <footer className="bg-white border-t border-secondary-200">
      <div className="max-w-7xl mx-auto py-4 px-4 sm:px-6 lg:px-8">
        <div className="flex justify-between items-center flex-col sm:flex-row">
          <p className="text-sm text-secondary-500">
            IB English B Conversation Practice - Powered by AI
          </p>
          <div className="mt-2 sm:mt-0">
            <a href="#" className="text-sm text-primary-600 hover:text-primary-500">Help</a>
            <span className="mx-2 text-secondary-300">|</span>
            <a href="#" className="text-sm text-primary-600 hover:text-primary-500">Privacy Policy</a>
          </div>
        </div>
      </div>
    </footer>
  );
}
