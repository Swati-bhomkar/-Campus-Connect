import mongoose from "mongoose";

const appSettingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: "platform",
      unique: true,
      immutable: true,
    },
    allowedEmailDomains: {
      type: [String],
      default: ["klebcahubli.in"],
    },
    globalReferralLimit: {
      type: Number,
      min: 1,
      max: 100,
      default: 5,
    },
    autoPromoteAlumni: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

const AppSettings = mongoose.model("AppSettings", appSettingsSchema);

export default AppSettings;
