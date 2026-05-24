export class QualityEvaluator {
    static async calculatePSNR(original: Blob, enhanced: Blob): Promise<number> {
        const img1 = await this.blobToData(original);
        const img2 = await this.blobToData(enhanced);

        if (img1.width !== img2.width || img1.height !== img2.height) {
            return -1;
        }

        const data1 = img1.data;
        const data2 = img2.data;
        let mse = 0;

        for (let i = 0; i < data1.length; i++) {
            const diff = data1[i] - data2[i];
            mse += diff * diff;
        }

        mse /= (data1.length);
        if (mse === 0) return 100;

        const psnr = 10 * Math.log10((255 * 255) / mse);
        return psnr;
    }

    private static blobToData(blob: Blob): Promise<ImageData> {
        return new Promise((resolve) => {
            const img = new Image();
            img.onload = () => {
                const canvas = document.createElement('canvas');
                canvas.width = img.width;
                canvas.height = img.height;
                const ctx = canvas.getContext('2d')!;
                ctx.drawImage(img, 0, 0);
                resolve(ctx.getImageData(0, 0, img.width, img.height));
            };
            img.src = URL.createObjectURL(blob);
        });
    }
}
