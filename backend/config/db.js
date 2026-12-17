import mongoose from "mongoose";

let listenersAttached = false;

export const connectDB = async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri || uri.includes("<username>") || uri.includes("<password>")) {
    throw new Error(
      "MONGODB_URI is not configured in .env. Please set your real MongoDB Atlas connection string."
    );
  }

  mongoose.set("strictQuery", true);

  if (!listenersAttached) {
    mongoose.connection.on("error", (err) => {
      console.error("[MongoDB Error]", err.message);
    });

    mongoose.connection.on("disconnected", () => {
      console.warn("[MongoDB] Disconnected from database.");
    });

    listenersAttached = true;
  }

  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 10000
  });

  console.log(`MongoDB connected: ${conn.connection.host}/${conn.connection.name}`);
  return conn;
};

export const disconnectDB = async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.connection.close();
    console.log("MongoDB connection closed.");
  }
};
