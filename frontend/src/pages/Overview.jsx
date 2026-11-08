// React hooks not needed for static overview

/**
 * Overview page component.
 * Displays a high-level view of the system status, usage metrics,
 * and controls for OllaSieve.
 * @returns {JSX.Element} The overview page UI.
 */
const Overview = () => {
  return (
    <div className="p-8">
      <h2 className="text-2xl font-bold mb-4">Overview</h2>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-2">Overview</h3>
          <p className="text-gray-600">
            This is the overview page showing the main dashboard for OllaSieve.
            It provides a high-level view of the system status, usage metrics,
            and controls.
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-2">Control Panel</h3>
          <p className="text-gray-600">
            The control panel allows you to start/stop the OllaSieve service and
            manage its configuration.
          </p>
        </div>
        <div className="bg-white rounded-lg shadow p-6">
          <h3 className="text-lg font-semibold mb-2">Usage Summary</h3>
          <p className="text-gray-600">
            Usage metrics are displayed here, including request counts, token
            usage, and cost.
          </p>
        </div>
      </div>
    </div>
  );
};

export default Overview;
