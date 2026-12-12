const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema(
  {
    brand: { type: String, required: true, trim: true, index: true },
    model: { type: String, required: true, trim: true, index: true },
    year: { type: Number, required: true, index: true },
    month: { type: Number, default: null }, // үйлдвэрлэсэн сар (1-12), сонголт
    price: { type: Number, required: true, min: 0, index: true }, // MNT
    mileage: { type: Number, required: true, min: 0 }, // km
    engine: { type: String, trim: true, default: '' },
    exteriorColor: { type: String, trim: true, default: '' },
    interiorColor: { type: String, trim: true, default: '' },
    description: { type: String, trim: true, default: '' },
    images: { type: [String], default: [] }, // Cloudinary URLs
    video: { type: String, default: '' }, // optional Cloudinary URL
    status: {
      type: String,
      enum: ['available', 'sold'],
      default: 'available',
      index: true,
    },
    featured: { type: Boolean, default: false, index: true },
    // Optional per-vehicle down payment %. null = use the global setting.
    downPercent: { type: Number, default: null },
    transmission: { type: String, default: '' }, // Автомат / Механик
    steering: { type: String, default: '' }, // Зүүн / Баруун
    drive: { type: String, default: '' }, // Хөтлөгч: Урдаа / Хойноо / 4WD / 2WD
    fuel: { type: String, default: '' }, // Бензин / Дизель / Хайбрид / Цахилгаан / Хий
  },
  { timestamps: true }
);

module.exports = mongoose.model('Vehicle', vehicleSchema);
