import { EnhancementModel } from './model';
import { ImageProcessor, AdjustmentParams } from './processor';

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';

export interface TaskInfo {
    id: string;
    status: TaskStatus;
    progress: number;
    result?: Blob;
    error?: string;
}

export class EnhancementAPI {
    private tasks: Map<string, TaskInfo> = new Map();
    private model: EnhancementModel;
    private processor: ImageProcessor;
    private onStatusChangeCallbacks: ((task: TaskInfo) => void)[] = [];

    constructor() {
        this.model = new EnhancementModel();
        this.processor = new ImageProcessor();
    }

    onStatusChange(callback: (task: TaskInfo) => void) {
        this.onStatusChangeCallbacks.push(callback);
    }

    private updateStatus(id: string, updates: Partial<TaskInfo>) {
        const task = this.tasks.get(id);
        if (task) {
            const updated = { ...task, ...updates };
            this.tasks.set(id, updated);
            this.onStatusChangeCallbacks.forEach(cb => cb(updated));
        }
    }

    async addTask(imageBlob: Blob): Promise<string> {
        const id = Math.random().toString(36).substring(7);
        const task: TaskInfo = { id, status: 'pending', progress: 0 };
        this.tasks.set(id, task);

        // Start processing asynchronously
        this.processTask(id, imageBlob);

        return id;
    }

    private async processTask(id: string, blob: Blob) {
        try {
            this.updateStatus(id, { status: 'processing', progress: 10 });

            // 1. Load Image
            const img = await this.loadImage(blob);
            this.updateStatus(id, { progress: 30 });

            // 2. AI Inference
            const params = await this.model.predict(img);
            this.updateStatus(id, { progress: 60 });

            // 3. Image Processing (WebGL)
            const resultBlob = await this.processor.process(img, params);
            this.updateStatus(id, { status: 'completed', progress: 100, result: resultBlob });

        } catch (err) {
            console.error(err);
            this.updateStatus(id, { status: 'failed', error: String(err) });
        }
    }

    private loadImage(blob: Blob): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = reject;
            img.src = URL.createObjectURL(blob);
        });
    }

    getStatus(id: string): TaskInfo | undefined {
        return this.tasks.get(id);
    }

    cancelTask(id: string): boolean {
        const task = this.tasks.get(id);
        if (task && (task.status === 'pending' || task.status === 'processing')) {
            this.updateStatus(id, { status: 'cancelled' });
            return true;
        }
        return false;
    }

    getResult(id: string): Blob | undefined {
        return this.tasks.get(id)?.result;
    }
}
