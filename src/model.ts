import * as tf from '@tensorflow/tfjs';
import { AdjustmentParams } from './processor';

export class EnhancementModel {
    private model: tf.LayersModel | null = null;
    private isInitializing: boolean = false;

    async load() {
        if (this.model || this.isInitializing) return;
        this.isInitializing = true;

        try {
            await tf.ready();

            const model = tf.sequential();
            
            model.add(tf.layers.conv2d({
                inputShape: [128, 128, 3],
                filters: 8,
                kernelSize: 3,
                activation: 'relu',
                padding: 'same',
                dataFormat: 'channelsLast'
            }));
            
            model.add(tf.layers.maxPooling2d({ poolSize: 2, dataFormat: 'channelsLast' }));
            model.add(tf.layers.conv2d({ 
                filters: 16, 
                kernelSize: 3, 
                activation: 'relu', 
                dataFormat: 'channelsLast' 
            }));
            model.add(tf.layers.globalAveragePooling2d({ dataFormat: 'channelsLast' }));
            model.add(tf.layers.dense({ units: 16, activation: 'relu' }));
            
            model.add(tf.layers.dense({ units: 3, activation: 'tanh' }));

            model.compile({ optimizer: 'adam', loss: 'meanSquaredError' });
            this.model = model;
        } catch (e) {
            console.error("Failed to initialize ML model:", e);
            throw e;
        } finally {
            this.isInitializing = false;
        }
    }

    async predict(imageElement: HTMLImageElement | HTMLCanvasElement): Promise<AdjustmentParams> {
        if (!this.model) await this.load();

        return tf.tidy(() => {
            const img = tf.browser.fromPixels(imageElement)
                .resizeBilinear([128, 128])
                .toFloat()
                .div(255.0)
                .expandDims(0);

            const prediction = this.model!.predict(img) as tf.Tensor;
            const data = prediction.dataSync();

            const avgBrightness = img.mean().dataSync()[0];
            
            return {
                brightness: (data[0] * 0.1) + (avgBrightness < 0.35 ? 0.2 : 0),
                
                contrast: 1.1 + (data[1] * 0.2),
                
                saturation: 1.2 + (data[2] * 0.2)
            };
        });
    }
}
