import {
  getAppSettings,
  updateAppSettings,
} from "../services/settingsService.js";

export const getPublicSettings = async (req, res) => {
  try {
    const settings = await getAppSettings();

    res.status(200).json({
      success: true,
      settings: {
        allowedEmailDomains: settings.allowedEmailDomains,
      },
    });
  } catch (error) {
    console.error("Get public settings error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch settings",
    });
  }
};

export const getAdminSettings = async (req, res) => {
  try {
    const settings = await getAppSettings();

    res.status(200).json({
      success: true,
      settings,
    });
  } catch (error) {
    console.error("Get admin settings error:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch settings",
    });
  }
};

export const updateAdminSettings = async (req, res) => {
  try {
    const settings = await updateAppSettings(req.body);

    res.status(200).json({
      success: true,
      message: "Settings saved successfully",
      settings,
    });
  } catch (error) {
    console.error("Update admin settings error:", error);
    res.status(400).json({
      success: false,
      message: error.message || "Failed to save settings",
    });
  }
};
