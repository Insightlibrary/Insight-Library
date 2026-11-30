import { randomUUID } from "node:crypto";
import express from "express";
import multer from "multer";

import { uploadPrivateObject } from "../services/b2StorageService.js";
import Content from "../models/Content.js";
import auth from "../middleware/auth.js";
import admin from "../middleware/admin.js";
import { uploadLimiter } from "../middleware/rateLimits.js";
import getExchangeRate from "../config/exchangeRates.js";

const router = express.Router();


// ==================================================
// ALLOWED FILE TYPES
// ==================================================

// These are the types we allow as the MAIN paid file.
const allowedMainTypes = [

  "application/pdf",

  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",

  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",

  "text/plain",
  "text/csv",

  "application/zip"

];


// ==================================================
// MULTER FILE UPLOAD SETTINGS
// ==================================================

const upload = multer({

  // Store the uploaded file temporarily in memory.
  // We will send it directly to Backblaze B2.
  storage: multer.memoryStorage(),

  // Maximum size for each uploaded file.
  limits: { fileSize: 50 * 1024 * 1024, files: 3, fields: 20, parts: 23 }

});


// ==================================================
// HELPER: CREATE SAFE FILE NAME
// ==================================================

function hasExpectedFileSignature(file) {
  const buffer = file?.buffer;
  if (!buffer?.length) return false;
  const type = file.mimetype;
  if (type === "application/pdf") return buffer.subarray(0, 5).toString() === "%PDF-";
  if (type === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  if (type === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === "image/webp") return buffer.subarray(0, 4).toString() === "RIFF" && buffer.subarray(8, 12).toString() === "WEBP";
  if (type === "application/zip" || type.includes("officedocument")) return buffer[0] === 0x50 && buffer[1] === 0x4b;
  if (type === "application/msword" || type === "application/vnd.ms-excel" || type === "application/vnd.ms-powerpoint") return buffer.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0]));
  if (type === "text/plain" || type === "text/csv") return !buffer.includes(0);
  return false;
}

function createSafeFileName(originalName) {

  const cleaned = String(originalName || "file")
    .replace(/[^a-zA-Z0-9._-]/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/^-+|-+$/g, "")
    .slice(-120);
  return cleaned || "upload-file";

}


// ==================================================
// ADMIN CONTENT UPLOAD
// ==================================================

router.post(
  "/upload",

  // User must be logged in.
  auth,
  admin,
  uploadLimiter,

  // Accept the three possible files.
  upload.fields([
    {
      name: "file",
      maxCount: 1
    },
    {
      name: "previewFile",
      maxCount: 1
    },
    {
      name: "cover",
      maxCount: 1
    }
  ]),

  async (req, res) => {

    try {

      // ==================================================
      // GET FORM INFORMATION
      // ==================================================

      const {
        title,
        description,
        contentType,
        price,
        priceCurrency,

        previewEnabled,
        previewPages,

      } = req.body;


      // ==================================================
      // CHECK REQUIRED INFORMATION
      // ==================================================

    if (typeof title !== "string" || typeof description !== "string" || !title.trim() || !description.trim() || title.length > 180 || description.length > 12000 || !contentType) {

  return res.status(400).json({
    message:
      "Title, description and content type are required"
  });

}

// ==================================================
// CHECK FREE OR PAID CONTENT
// ==================================================

if (
  contentType !== "free" &&
  contentType !== "paid"
) {

  return res.status(400).json({
    message:
      "Content type must be free or paid"
  });

}


// ==================================================
// PRICE AND CURRENCY VALIDATION
// ==================================================

const supportedCurrencies = [
  "NGN",
  "USD",
  "GBP",
  "EUR",
  "CAD",
  "AUD",
  "ZAR"
];


// ==================================================
// FREE CONTENT
// ==================================================

if (contentType === "free") {

  // Free content always has zero price.
  req.body.price = 0;

  // Free content does not need currency validation.
  req.body.priceCurrency = "NGN";

}


// ==================================================
// PAID CONTENT
// ==================================================

if (contentType === "paid") {

  // Check that a price was supplied.
  if (
    price === undefined ||
    price === null ||
    price === ""
  ) {

    return res.status(400).json({
      message:
        "Paid content must have a price"
    });

  }


  // Convert price to a number.
  const numericPrice = Number(price);


  // Make sure the price is a valid positive number.
  if (
    !Number.isFinite(numericPrice) ||
    numericPrice <= 0
  ) {

    return res.status(400).json({
      message:
        "Paid content must have a valid price"
    });

  }


  // Check the selected currency.
  if (
    !supportedCurrencies.includes(
      priceCurrency
    )
  ) {

    return res.status(400).json({
      message:
        "This pricing currency is not supported"
    });

  }


  // Get the current exchange rate
  // from the creator's currency to NGN.
  const exchangeRate =
    await getExchangeRate(
      priceCurrency,
      "NGN"
    );


  // Calculate the approximate NGN value.
  const ngnEquivalent =
    numericPrice * exchangeRate;


  // Enforce the ₦1,500 minimum.
  if (ngnEquivalent < 1500) {

    return res.status(400).json({

      message:
        "Paid content must be at least the equivalent of ₦1,500",

      ngnEquivalent:
        Math.round(ngnEquivalent * 100) / 100

    });

  }

}



      // ==================================================
      // GET UPLOADED FILES
      // ==================================================

      const mainFile =
        req.files?.file?.[0];

      const previewFile =
        req.files?.previewFile?.[0];

      const coverFile =
        req.files?.cover?.[0];


      // ==================================================
      // MAIN FILE IS REQUIRED
      // ==================================================

      if (!mainFile) {

        return res.status(400).json({
          message:
            "Main content file is required"
        });

      }


      // ==================================================
      // CHECK MAIN FILE TYPE
      // ==================================================

      if (!allowedMainTypes.includes(mainFile.mimetype) || !hasExpectedFileSignature(mainFile)) {

        return res.status(400).json({
          message:
            "This main file type is not supported"
        });

      }


      // ==================================================
      // PREVIEW FILE CHECK
      // ==================================================

      if (previewFile) {

        if (previewFile.mimetype !== "application/pdf" || !hasExpectedFileSignature(previewFile)) {

          return res.status(400).json({
            message:
              "Preview file must be a PDF"
          });

        }

      }


      // ==================================================
      // COVER IMAGE CHECK
      // ==================================================

      if (coverFile) {

        const allowedCoverTypes = [

          "image/jpeg",
          "image/png",
          "image/webp"

        ];

        if (!allowedCoverTypes.includes(coverFile.mimetype) || !hasExpectedFileSignature(coverFile)) {

          return res.status(400).json({
            message:
              "Cover must be JPG, PNG or WebP"
          });

        }

      }


      // ==================================================
      // CREATE SAFE MAIN FILE NAME
      // ==================================================

      const safeMainFileName =
        createSafeFileName(
          mainFile.originalname
        );


      // ==================================================
      // CREATE MAIN B2 KEY
      // ==================================================

      const mainFileKey =
        `contents/${randomUUID()}-${safeMainFileName}`;


      // ==================================================
      // UPLOAD MAIN FILE TO B2
      // ==================================================

      await uploadPrivateObject({ key: mainFileKey, body: mainFile.buffer, contentType: mainFile.mimetype });


      // ==================================================
      // PREVIEW FILE
      // ==================================================

      let previewFileKey = "";


      if (previewFile) {

        const safePreviewFileName =
          createSafeFileName(
            previewFile.originalname
          );


        previewFileKey =
          `previews/${randomUUID()}-${safePreviewFileName}`;


        await uploadPrivateObject({ key: previewFileKey, body: previewFile.buffer, contentType: "application/pdf" });

      }


      // ==================================================
      // COVER IMAGE
      // ==================================================

      let coverFileKey = "";


      if (coverFile) {

        const safeCoverFileName =
          createSafeFileName(
            coverFile.originalname
          );


        coverFileKey =
          `covers/${randomUUID()}-${safeCoverFileName}`;


        await uploadPrivateObject({ key: coverFileKey, body: coverFile.buffer, contentType: coverFile.mimetype });

      }


      // ==================================================
      // PREVIEW SETTINGS
      // ==================================================

      const isPreviewEnabled =
        previewEnabled === "true";


      const numberOfPreviewPages =
        Number(previewPages) || 0;


      // ==================================================
      // CREATE CONTENT RECORD
      // ==================================================

      const content =
        new Content({

          // Basic information
          title:
            title.trim(),

          description:
            description.trim(),
            
         contentType:
            contentType,

          price:
  contentType === "free"
    ? 0
    : Number(price),

priceCurrency:
  contentType === "free"
    ? "NGN"
    : priceCurrency,

          // Main paid file
          fileUrl:
            mainFileKey,

          fileName:
            safeMainFileName,

          fileType:
            mainFile.mimetype,

          fileSizeBytes:
            mainFile.size,


          // Preview
          previewEnabled:
            isPreviewEnabled,

          previewFileUrl:
            previewFileKey,

          previewPages:
            numberOfPreviewPages,


          // Cover
          coverImageUrl:
            coverFileKey,

        });


      // ==================================================
      // SAVE CONTENT TO MONGODB
      // ==================================================

      await content.save();


      // ==================================================
      // SUCCESS RESPONSE
      // ==================================================

      res.status(201).json({

        message:
          "Content uploaded successfully",

        content

      });
    } catch (error) {
      throw error;
    }

  }

);

export default router;
