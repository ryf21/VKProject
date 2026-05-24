import { EnhancementAPI, TaskInfo } from './api';
import { QualityEvaluator } from './evaluator';

const api = new EnhancementAPI();

const dropZone = document.getElementById('dropZone')!;
const fileInput = document.getElementById('fileInput') as HTMLInputElement;
const emptyState = document.getElementById('emptyState')!;
const loader = document.getElementById('loader')!;
const statusCard = document.getElementById('statusCard')!;
const imageInfo = document.getElementById('imageInfo')!;
const taskStatusText = document.getElementById('taskStatus')!;
const progressBar = document.getElementById('progressBar')!;
const processingTimeText = document.getElementById('processingTime')!;
const qualityResult = document.getElementById('qualityResult')!;

const tabResult = document.getElementById('tabResult')!;
const tabCompare = document.getElementById('tabCompare')!;
const resultView = document.getElementById('resultView')!;
const compareView = document.getElementById('compareView')!;
const downloadBtn = document.getElementById('downloadBtn') as HTMLAnchorElement;

const mainPreview = document.getElementById('mainPreview') as HTMLImageElement;
const compareBefore = document.getElementById('compareBefore') as HTMLImageElement;
const compareAfter = document.getElementById('compareAfter') as HTMLImageElement;
const compareAfterWrap = document.getElementById('compareAfterWrap')!;
const slider = document.getElementById('slider')!;
const compContainer = document.getElementById('compContainer')!;

let currentTaskId: string | null = null;
let originalBlob: Blob | null = null;
let startTime: number = 0;

const MAX_MEGAPIXELS = 15;

function syncSliderSize() {
    if (compContainer) {
        const width = compContainer.offsetWidth;
        document.documentElement.style.setProperty('--container-width', `${width}px`);
    }
}

window.addEventListener('resize', syncSliderSize);

function setActiveTab(tab: 'result' | 'compare') {
    if (tab === 'result') {
        tabResult.classList.add('active');
        tabCompare.classList.remove('active');
        resultView.classList.remove('hidden');
        compareView.classList.add('hidden');
    } else {
        tabCompare.classList.add('active');
        tabResult.classList.remove('active');
        compareView.classList.remove('hidden');
        resultView.classList.add('hidden');
        syncSliderSize();
        updateSliderPosition(50);
    }
}

tabResult.onclick = () => setActiveTab('result');
tabCompare.onclick = () => setActiveTab('compare');

let isDragging = false;
function updateSliderPosition(percent: number) {
    const p = Math.max(0, Math.min(100, percent));
    slider.style.left = `${p}%`;
    compareAfterWrap.style.width = `${p}%`;
}

slider.onmousedown = (e) => { e.preventDefault(); isDragging = true; };
window.addEventListener('mouseup', () => isDragging = false);
window.addEventListener('mousemove', (e) => {
    if (!isDragging) return;
    const rect = compContainer.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percent = (x / rect.width) * 100;
    updateSliderPosition(percent);
});

slider.ontouchstart = () => isDragging = true;
window.addEventListener('touchend', () => isDragging = false);
window.addEventListener('touchmove', (e) => {
    if (!isDragging) return;
    const rect = compContainer.getBoundingClientRect();
    const touch = e.touches[0];
    const x = touch.clientX - rect.left;
    const percent = (x / rect.width) * 100;
    updateSliderPosition(percent);
});

dropZone.onclick = () => fileInput.click();
fileInput.onchange = () => { if (fileInput.files?.[0]) handleFile(fileInput.files[0]); };
dropZone.ondrop = (e) => {
    e.preventDefault();
    const file = e.dataTransfer?.files[0];
    if (file) handleFile(file);
};
dropZone.ondragover = (e) => e.preventDefault();

async function handleFile(file: File) {
    const img = new Image();
    const url = URL.createObjectURL(file);
    
    img.onload = async () => {
        const mpk = (img.width * img.height) / 1000000;
        
        if (mpk > MAX_MEGAPIXELS) {
            alert(`Ошибка: Изображение слишком большое (${mpk.toFixed(1)} Мпк). Максимум — ${MAX_MEGAPIXELS} Мпк.`);
            URL.revokeObjectURL(url);
            return;
        }

        originalBlob = file;
        startTime = performance.now();
        
        emptyState.classList.add('hidden');
        resultView.classList.add('hidden');
        compareView.classList.add('hidden');
        loader.classList.remove('hidden');
        statusCard.classList.remove('hidden');
        
        compareBefore.src = url;
        currentTaskId = await api.addTask(file);
    };

    img.onerror = () => {
        alert("Не удалось загрузить изображение. Поддерживаются форматы JPG, PNG, BMP.");
    };

    img.src = url;
}

api.onStatusChange((task: TaskInfo) => {
    if (task.id !== currentTaskId) return;
    taskStatusText.innerText = task.status === 'completed' ? 'Готово' : 
                               task.status === 'failed' ? 'Ошибка' : 'В процессе';
    progressBar.style.width = `${task.progress}%`;

    if (task.status === 'completed' && task.result) {
        const timeTaken = ((performance.now() - startTime) / 1000).toFixed(1);
        processingTimeText.innerText = `${timeTaken} с`;
        showResult(task.result);
    } else if (task.status === 'failed') {
        loader.classList.add('hidden');
        alert("Произошла ошибка при обработке: " + (task.error || "неизвестная ошибка"));
    }
});

async function showResult(blob: Blob) {
    const url = URL.createObjectURL(blob);
    mainPreview.src = url;
    compareAfter.src = url;
    
    loader.classList.add('hidden');
    setActiveTab('result');

    downloadBtn.href = url;
    downloadBtn.classList.remove('pointer-events-none', 'opacity-50');

    const img = new Image();
    img.onload = () => {
        imageInfo.innerText = `${img.width} X ${img.height} PX`;
        imageInfo.classList.remove('hidden');
        syncSliderSize();
    };
    img.src = url;

    if (originalBlob) {
        const psnr = await QualityEvaluator.calculatePSNR(originalBlob, blob);
        qualityResult.innerText = psnr > 0 ? `${psnr.toFixed(1)} дБ` : 'N/A';
    }
}
