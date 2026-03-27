import { Button } from "@/components/ui/button";
import { Link } from "react-router";
import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";

function App() {
  return (
    <div className="flex flex-col min-h-[calc(100vh-3.5rem)]">
      <section className="flex-1 flex flex-col items-center justify-center">
        <div className="px-6 max-w-2xl text-center space-y-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: "easeOut" }}
            className="space-y-4"
          >
            <h1 className="text-5xl sm:text-6xl md:text-7xl font-bold tracking-tight leading-[1.08]">
              <span className="text-primary">AI UI</span> Comparator
            </h1>
            <p className="text-muted-foreground text-lg max-w-md mx-auto leading-relaxed">
              Same prompt, multiple models, side-by-side results.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.3 }}
            className="flex flex-col sm:flex-row gap-3 justify-center"
          >
            <Link to="/requests">
              <Button size="lg" className="text-base h-11 px-8 gap-2">
                New Evaluation
                <ArrowRight className="w-4 h-4" />
              </Button>
            </Link>
            <Link to="/runs">
              <Button
                variant="outline"
                size="lg"
                className="text-base h-11 px-8"
              >
                View Results
              </Button>
            </Link>
          </motion.div>
        </div>
      </section>
    </div>
  );
}

export default App;
