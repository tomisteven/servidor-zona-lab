import mongoose from 'mongoose';

const galleryItemSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true, unique: true, trim: true, maxlength: 255 },
    alt: { type: String, default: '', trim: true, maxlength: 200 },
    caption: { type: String, default: '', trim: true, maxlength: 200 },
    order: { type: Number, default: 0, min: 0 },
    hidden: { type: Boolean, default: false },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

galleryItemSchema.index({ order: 1, createdAt: -1 });

export const GalleryItem =
  mongoose.models.GalleryItem ?? mongoose.model('GalleryItem', galleryItemSchema);
