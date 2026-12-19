import express from "express";
import { createCar } from "../../controllers/car.controller/create.car.js";
import { getAllCars } from "../../controllers/car.controller/get.car.js";
import {
  deleteCar,
  markCarServiceCompleted,
  updateCar,
} from "../../controllers/car.controller/update.car.js";

const app = express.Router();

app.post("/create-car", createCar);
app.get("/get-cars", getAllCars);
app.put("/update-car/:id", updateCar);
app.post("/cars/:id/service-done", markCarServiceCompleted);
app.delete("/delete-car/:id", deleteCar);

export default app;
