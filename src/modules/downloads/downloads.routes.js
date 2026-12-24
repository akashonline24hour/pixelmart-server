import { Router } from "express";
import verifyToken from "../../middleware/verifyToken.js";
import { verifyBuyer } from "../../middleware/verifyRole.js";
import { download, myDownloads } from "./downloads.controller.js";

const router = Router();

router.use(verifyToken, verifyBuyer);

router.get("/", myDownloads);
router.post("/:productId", download);

export default router;
