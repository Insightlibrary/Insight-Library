import mongoose from "mongoose";

const userSchema = new mongoose.Schema({

  name: {
    type: String,
    trim: true,
    required: true
  },

  email: {
    type: String,
    lowercase: true,
    trim: true,
    required: true,
    unique: true
  },

  password: {
    type: String,
    required: true
  },

  role: {
    type: String,
    enum: ["admin", "user"],
    default: "user"
  },

  age: Number,

  avatar: String,

  createdAt: {
    type: Date,
    default: Date.now
  }

});

// Older records may still carry the removed creator role. Normalize it on the next save.
userSchema.pre("validate", function () {
  if (this.role === "creator") this.role = "user";
});

const User = mongoose.models.User || mongoose.model("User", userSchema);
export default User;