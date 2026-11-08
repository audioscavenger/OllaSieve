import { useState, useEffect } from "react";

/**
 * UsageRail page component.
 * Displays a rail-style visualization of usage metrics (requests, tokens, dollars).
 * @returns {JSX.Element} The usage rail page UI.
 */
const UsageRail = () => {
  // Mock usage data - in a real app this would come from the backend API
  const usageData = {
    requests: 75,
    tokens: 89,
    dollars: 45.5,
  };

  // Rail flash state for breach alerts
  const [flashMessage, setFlashMessage] = useState(null);
  const [flashDuration, setFlashDuration] = useState(0);

  // Reset flash after duration
  useEffect(() => {
    if (flashMessage) {
      const timer = setTimeout(() => {
        setFlashMessage(null);
        setFlashDuration(0);
      }, flashDuration);
      return () => clearTimeout(timer);
    }
  }, [flashMessage, flashDuration]);

  return (
    <div className="p-8">
      <h2 className="text-2xl font-bold mb-4">Usage Rail</h2>

      {/* Rail Flash */}
      {flashMessage && (
        <div className="fixed top-4 left-4 bg-red-600 text-white px-4 py-2 rounded-lg shadow-md z-50">
          {flashMessage}
        </div>
      )}

      <div className="space-y-6">
        {/* Requests bar */}
        <div className="flex items-end gap-4">
          <div className="flex-1 bg-blue-500 rounded-t-lg p-4">
            <div className="h-4 bg-white rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-blue-400 to-cyan-400"
                style={{ width: usageData.requests + "%" }}
              />
            </div>
            <span className="text-white mt-2 font-bold">
              {usageData.requests}% requests
            </span>
          </div>
          <div className="flex-1 flex items-center justify-between">
            <span className="text-gray-600">Requests</span>
            <span className="text-blue-500 font-bold">
              {usageData.requests}%
            </span>
          </div>
        </div>

        {/* Tokens bar */}
        <div className="flex items-end gap-4">
          <div className="flex-1 bg-purple-500 rounded-t-lg p-4">
            <div className="h-4 bg-white rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-purple-400 to-pink-400"
                style={{ width: usageData.tokens + "%" }}
              />
            </div>
            <span className="text-white mt-2 font-bold">
              {usageData.tokens}% tokens
            </span>
          </div>
          <div className="flex-1 flex items-center justify-between">
            <span className="text-gray-600">Tokens</span>
            <span className="text-purple-500 font-bold">
              {usageData.tokens}%
            </span>
          </div>
        </div>

        {/* Dollars bar */}
        <div className="flex items-end gap-4">
          <div className="flex-1 bg-green-500 rounded-t-lg p-4">
            <div className="h-4 bg-white rounded-full overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-green-400 to-emerald-400"
                style={{ width: usageData.dollars + "%" }}
              />
            </div>
            <span className="text-white mt-2 font-bold">
              ${usageData.dollars.toFixed(2)}
            </span>
          </div>
          <div className="flex-1 flex items-center justify-between">
            <span className="text-gray-600">Dollars</span>
            <span className="text-green-500 font-bold">
              ${usageData.dollars.toFixed(2)}
            </span>
          </div>
        </div>
      </div>

      {/* Rail Flash Bubble - shows remaining quota */}
      <div className="fixed top-8 right-8 z-50">
        {flashMessage && (
          <div className="bg-blue-600 text-white px-4 py-2 rounded-lg shadow-md text-sm font-medium">
            {flashMessage}
          </div>
        )}
      </div>
    </div>
  );
};

export default UsageRail;
