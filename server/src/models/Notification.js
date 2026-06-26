import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
  userId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  type: {
    type: String,
    enum: ["connection_request", "connection_accepted", "connection_rejected", "referral_update", "referral_rejected", "admin_notice", "post_relevant", "post_flagged"],
    required: true,
  },
  title: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
  },
  read: {
    type: Boolean,
    default: false,
  },
  isRead: {
    type: Boolean,
    default: false,
  },
  relatedPostId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Post",
    default: null,
  },
  linkTo: {
    type: String,
    default: null,
  },
  connectionId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "Connection",
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

notificationSchema.pre("save", function(next) {
  if (this.isModified("read") && !this.isModified("isRead")) {
    this.isRead = this.read;
  }

  if (this.isModified("isRead") && !this.isModified("read")) {
    this.read = this.isRead;
  }

  next();
});

notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, read: 1 });

export default mongoose.model("Notification", notificationSchema);
