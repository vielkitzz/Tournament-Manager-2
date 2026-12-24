import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";

// Keep existing animations while using the same control as every other screen.
export const MotionButton = motion.create(Button);