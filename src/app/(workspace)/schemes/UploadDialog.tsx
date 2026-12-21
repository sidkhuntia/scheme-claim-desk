"use client";

import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { UploadForm } from "./UploadForm";

export function UploadDialog({ brands }: { brands: { id: string; name: string }[] }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button>
          <Upload aria-hidden className="size-4" />
          Upload circular
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Upload circular</DialogTitle>
          <DialogDescription>
            A brand PDF or a photo someone forwarded. The scheme is read, and every value is shown beside the words it came from.
          </DialogDescription>
        </DialogHeader>
        <UploadForm brands={brands} embedded />
      </DialogContent>
    </Dialog>
  );
}
