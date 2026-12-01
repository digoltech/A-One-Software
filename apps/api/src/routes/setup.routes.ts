import { Router } from "express";
import { getStatus, initialize } from "../controllers/setup.controller.js";

export const setupRouter = Router();

setupRouter.get("/status", getStatus);
setupRouter.post("/initialize", initialize);
