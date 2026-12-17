import { AppError } from "../utils/AppError.js";

export const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let code = err.code || "INTERNAL_SERVER_ERROR";
  let message = err.message || "An unexpected error occurred.";

  if (err instanceof AppError) {
    statusCode = err.statusCode;
    code = err.code;
    message = err.message;
  } else if (err.name === "ValidationError") {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = Object.values(err.errors || {})
      .map((e) => e.message)
      .join("; ");
  } else if (err.name === "CastError") {
    statusCode = 400;
    code = "VALIDATION_ERROR";
    message = `Invalid identifier format for field "${err.path}".`;
  } else if (err.code === 11000) {
    statusCode = 409;
    code = "DUPLICATE";
    const dupFields = Object.keys(err.keyPattern || {}).join(", ");
    message = dupFields
      ? `Duplicate value for unique field(s): ${dupFields}.`
      : "Resource already exists.";
  } else if (
    err.hasErrorLabel?.("TransientTransactionError") ||
    err.codeName === "WriteConflict"
  ) {
    statusCode = 409;
    code = "TRANSACTION_CONFLICT";
    message = "Concurrent modification conflict. Please retry the request.";
  } else if (statusCode === 500 && process.env.NODE_ENV === "production") {
    message = "Internal server error.";
  }

  if (statusCode >= 500) {
    console.error("[Server Error]", err);
  }

  res.status(statusCode).json({
    success: false,
    error: {
      code,
      message
    }
  });
};
