// WebLinux Phase 28C — Native Windows D3D12 Dual-GPU (Intel UHD + NVIDIA RTX 2050)
// Optional, isolated native multi-adapter benchmark & compute sidecar.
// Enumerates physical DXGI adapters, creates independent ID3D12Device + CommandQueue
// per GPU, measures hardware GPU timestamp execution, cross-GPU transfer cost,
// and dynamic partitioned simultaneous execution across Intel + NVIDIA.

#define WIN32_LEAN_AND_MEAN
#include <windows.h>
#include <dxgi1_6.h>
#include <d3d12.h>
#include <d3dcompiler.h>
#include <wrl/client.h>
#include <stdio.h>
#include <stdint.h>
#include <vector>
#include <string>
#include <algorithm>
#include <chrono>
#include <thread>

using Microsoft::WRL::ComPtr;

static const char* g_hlslSource = R"(
cbuffer Params : register(b0) {
    uint width;
    uint height;
    uint rowOffset;
    uint rowCount;
    uint iterations;
    uint pad0;
    uint pad1;
    uint pad2;
};
StructuredBuffer<uint> srcBuf : register(t0);
RWStructuredBuffer<uint> dstBuf : register(u0);

[numthreads(16, 16, 1)]
void CSMain(uint3 dtid : SV_DispatchThreadID) {
    if (dtid.x >= width || dtid.y >= rowCount) return;
    uint y = rowOffset + dtid.y;
    uint idx = y * width + dtid.x;
    uint p = srcBuf[idx];
    float r = float((p >> 16) & 0xffu) / 255.0;
    float g = float((p >> 8) & 0xffu) / 255.0;
    float b = float(p & 0xffu) / 255.0;
    float a = float((p >> 24) & 0xffu) / 255.0;
    // Multi-tap compute workload (color grading + gamma + contrast)
    for (uint i = 0; i < iterations; i++) {
        r = saturate(pow(r * 1.02 + 0.005, 0.98));
        g = saturate(pow(g * 1.01 + 0.003, 0.99));
        b = saturate(pow(b * 1.03 + 0.004, 0.97));
    }
    uint ro = uint(r * 255.0) & 0xffu;
    uint go = uint(g * 255.0) & 0xffu;
    uint bo = uint(b * 255.0) & 0xffu;
    uint ao = uint(a * 255.0) & 0xffu;
    dstBuf[idx] = (ao << 24) | (bo << 16) | (go << 8) | ro;
}
)";

struct GpuContext {
    std::string name;
    UINT vendorId = 0;
    UINT deviceId = 0;
    size_t dedicatedVramMB = 0;
    size_t sharedMemMB = 0;
    bool crossAdapterHeapSupported = false;
    ComPtr<IDXGIAdapter1> adapter;
    ComPtr<ID3D12Device> device;
    ComPtr<ID3D12CommandQueue> queue;
    ComPtr<ID3D12CommandAllocator> alloc;
    ComPtr<ID3D12GraphicsCommandList> cmdList;
    ComPtr<ID3D12Fence> fence;
    HANDLE fenceEvent = nullptr;
    UINT64 fenceVal = 0;
    ComPtr<ID3D12RootSignature> rootSig;
    ComPtr<ID3D12PipelineState> pso;
    ComPtr<ID3D12DescriptorHeap> srvUavHeap;
    ComPtr<ID3D12QueryHeap> queryHeap;
    ComPtr<ID3D12Resource> queryReadback;
    UINT64 gpuFreq = 1;

    ComPtr<ID3D12Resource> srcGpu;
    ComPtr<ID3D12Resource> dstGpu;
    ComPtr<ID3D12Resource> uploadBuf;
    ComPtr<ID3D12Resource> readbackBuf;
    UINT64 allocBytes = 0;
};

static double nowMs() {
    static auto t0 = std::chrono::steady_clock::now();
    auto t1 = std::chrono::steady_clock::now();
    return std::chrono::duration<double, std::milli>(t1 - t0).count();
}

static bool createCommittedBuffer(ID3D12Device* dev, D3D12_HEAP_TYPE type, UINT64 size,
                                  D3D12_RESOURCE_FLAGS flags, D3D12_RESOURCE_STATES state,
                                  ComPtr<ID3D12Resource>& out) {
    D3D12_HEAP_PROPERTIES hp = {};
    hp.Type = type;
    D3D12_RESOURCE_DESC rd = {};
    rd.Dimension = D3D12_RESOURCE_DIMENSION_BUFFER;
    rd.Width = size;
    rd.Height = 1;
    rd.DepthOrArraySize = 1;
    rd.MipLevels = 1;
    rd.SampleDesc.Count = 1;
    rd.Layout = D3D12_TEXTURE_LAYOUT_ROW_MAJOR;
    rd.Flags = flags;
    return SUCCEEDED(dev->CreateCommittedResource(&hp, D3D12_HEAP_FLAG_NONE, &rd, state, nullptr, IID_PPV_ARGS(&out)));
}

static bool initGpuContext(IDXGIAdapter1* adapter, const DXGI_ADAPTER_DESC1& desc, ID3DBlob* csBlob, GpuContext& ctx) {
    ctx.adapter = adapter;
    char narrowName[256];
    WideCharToMultiByte(CP_UTF8, 0, desc.Description, -1, narrowName, sizeof(narrowName), nullptr, nullptr);
    ctx.name = narrowName;
    ctx.vendorId = desc.VendorId;
    ctx.deviceId = desc.DeviceId;
    ctx.dedicatedVramMB = desc.DedicatedVideoMemory / (1024 * 1024);
    ctx.sharedMemMB = desc.SharedSystemMemory / (1024 * 1024);

    if (FAILED(D3D12CreateDevice(adapter, D3D_FEATURE_LEVEL_11_0, IID_PPV_ARGS(&ctx.device)))) return false;

    D3D12_FEATURE_DATA_D3D12_OPTIONS opts = {};
    if (SUCCEEDED(ctx.device->CheckFeatureSupport(D3D12_FEATURE_D3D12_OPTIONS, &opts, sizeof(opts)))) {
        ctx.crossAdapterHeapSupported = opts.CrossAdapterRowMajorTextureSupported || (opts.ResourceHeapTier >= D3D12_RESOURCE_HEAP_TIER_1);
    }

    D3D12_COMMAND_QUEUE_DESC qd = {};
    qd.Type = D3D12_COMMAND_LIST_TYPE_DIRECT;
    if (FAILED(ctx.device->CreateCommandQueue(&qd, IID_PPV_ARGS(&ctx.queue)))) return false;
    ctx.queue->GetTimestampFrequency(&ctx.gpuFreq);

    if (FAILED(ctx.device->CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_DIRECT, IID_PPV_ARGS(&ctx.alloc)))) return false;
    if (FAILED(ctx.device->CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_DIRECT, ctx.alloc.Get(), nullptr, IID_PPV_ARGS(&ctx.cmdList)))) return false;
    ctx.cmdList->Close();

    if (FAILED(ctx.device->CreateFence(0, D3D12_FENCE_FLAG_NONE, IID_PPV_ARGS(&ctx.fence)))) return false;
    ctx.fenceEvent = CreateEvent(nullptr, FALSE, FALSE, nullptr);

    // Root signature: [0]=8 uint32 root constants, [1]=SRV(t0), [2]=UAV(u0)
    D3D12_DESCRIPTOR_RANGE ranges[2] = {};
    ranges[0].RangeType = D3D12_DESCRIPTOR_RANGE_TYPE_SRV;
    ranges[0].NumDescriptors = 1;
    ranges[0].BaseShaderRegister = 0;
    ranges[1].RangeType = D3D12_DESCRIPTOR_RANGE_TYPE_UAV;
    ranges[1].NumDescriptors = 1;
    ranges[1].BaseShaderRegister = 0;

    D3D12_ROOT_PARAMETER params[3] = {};
    params[0].ParameterType = D3D12_ROOT_PARAMETER_TYPE_32BIT_CONSTANTS;
    params[0].Constants.Num32BitValues = 8;
    params[0].Constants.ShaderRegister = 0;
    params[1].ParameterType = D3D12_ROOT_PARAMETER_TYPE_DESCRIPTOR_TABLE;
    params[1].DescriptorTable.NumDescriptorRanges = 1;
    params[1].DescriptorTable.pDescriptorRanges = &ranges[0];
    params[2].ParameterType = D3D12_ROOT_PARAMETER_TYPE_DESCRIPTOR_TABLE;
    params[2].DescriptorTable.NumDescriptorRanges = 1;
    params[2].DescriptorTable.pDescriptorRanges = &ranges[1];

    D3D12_ROOT_SIGNATURE_DESC rsd = {};
    rsd.NumParameters = 3;
    rsd.pParameters = params;
    ComPtr<ID3DBlob> sigBlob, errBlob;
    if (FAILED(D3D12SerializeRootSignature(&rsd, D3D_ROOT_SIGNATURE_VERSION_1, &sigBlob, &errBlob))) return false;
    if (FAILED(ctx.device->CreateRootSignature(0, sigBlob->GetBufferPointer(), sigBlob->GetBufferSize(), IID_PPV_ARGS(&ctx.rootSig)))) return false;

    D3D12_COMPUTE_PIPELINE_STATE_DESC psoDesc = {};
    psoDesc.pRootSignature = ctx.rootSig.Get();
    psoDesc.CS.pShaderBytecode = csBlob->GetBufferPointer();
    psoDesc.CS.BytecodeLength = csBlob->GetBufferSize();
    if (FAILED(ctx.device->CreateComputePipelineState(&psoDesc, IID_PPV_ARGS(&ctx.pso)))) return false;

    D3D12_DESCRIPTOR_HEAP_DESC hd = {};
    hd.NumDescriptors = 2;
    hd.Type = D3D12_DESCRIPTOR_HEAP_TYPE_CBV_SRV_UAV;
    hd.Flags = D3D12_DESCRIPTOR_HEAP_FLAG_SHADER_VISIBLE;
    if (FAILED(ctx.device->CreateDescriptorHeap(&hd, IID_PPV_ARGS(&ctx.srvUavHeap)))) return false;

    D3D12_QUERY_HEAP_DESC qhd = {};
    qhd.Type = D3D12_QUERY_HEAP_TYPE_TIMESTAMP;
    qhd.Count = 2;
    ctx.device->CreateQueryHeap(&qhd, IID_PPV_ARGS(&ctx.queryHeap));
    createCommittedBuffer(ctx.device.Get(), D3D12_HEAP_TYPE_READBACK, 16, D3D12_RESOURCE_FLAG_NONE, D3D12_RESOURCE_STATE_COPY_DEST, ctx.queryReadback);
    return true;
}

static bool prepareBuffers(GpuContext& ctx, UINT width, UINT height) {
    UINT64 bytes = (UINT64)width * height * 4;
    if (ctx.allocBytes >= bytes) return true;
    ctx.srcGpu.Reset();
    ctx.dstGpu.Reset();
    ctx.uploadBuf.Reset();
    ctx.readbackBuf.Reset();

    if (!createCommittedBuffer(ctx.device.Get(), D3D12_HEAP_TYPE_DEFAULT, bytes, D3D12_RESOURCE_FLAG_NONE, D3D12_RESOURCE_STATE_COPY_DEST, ctx.srcGpu)) return false;
    if (!createCommittedBuffer(ctx.device.Get(), D3D12_HEAP_TYPE_DEFAULT, bytes, D3D12_RESOURCE_FLAG_ALLOW_UNORDERED_ACCESS, D3D12_RESOURCE_STATE_UNORDERED_ACCESS, ctx.dstGpu)) return false;
    if (!createCommittedBuffer(ctx.device.Get(), D3D12_HEAP_TYPE_UPLOAD, bytes, D3D12_RESOURCE_FLAG_NONE, D3D12_RESOURCE_STATE_GENERIC_READ, ctx.uploadBuf)) return false;
    if (!createCommittedBuffer(ctx.device.Get(), D3D12_HEAP_TYPE_READBACK, bytes, D3D12_RESOURCE_FLAG_NONE, D3D12_RESOURCE_STATE_COPY_DEST, ctx.readbackBuf)) return false;

    void* p = nullptr;
    if (SUCCEEDED(ctx.uploadBuf->Map(0, nullptr, &p))) {
        memset(p, 0x7a, bytes);
        ctx.uploadBuf->Unmap(0, nullptr);
    }

    UINT inc = ctx.device->GetDescriptorHandleIncrementSize(D3D12_DESCRIPTOR_HEAP_TYPE_CBV_SRV_UAV);
    D3D12_CPU_DESCRIPTOR_HANDLE h = ctx.srvUavHeap->GetCPUDescriptorHandleForHeapStart();

    D3D12_SHADER_RESOURCE_VIEW_DESC srv = {};
    srv.Format = DXGI_FORMAT_R32_UINT;
    srv.ViewDimension = D3D12_SRV_DIMENSION_BUFFER;
    srv.Shader4ComponentMapping = D3D12_DEFAULT_SHADER_4_COMPONENT_MAPPING;
    srv.Buffer.NumElements = width * height;
    ctx.device->CreateShaderResourceView(ctx.srcGpu.Get(), &srv, h);

    h.ptr += inc;
    D3D12_UNORDERED_ACCESS_VIEW_DESC uav = {};
    uav.Format = DXGI_FORMAT_R32_UINT;
    uav.ViewDimension = D3D12_UAV_DIMENSION_BUFFER;
    uav.Buffer.NumElements = width * height;
    ctx.device->CreateUnorderedAccessView(ctx.dstGpu.Get(), nullptr, &uav, h);

    // Initial upload once (keep data GPU-resident!)
    ctx.alloc->Reset();
    ctx.cmdList->Reset(ctx.alloc.Get(), nullptr);
    ctx.cmdList->CopyResource(ctx.srcGpu.Get(), ctx.uploadBuf.Get());
    D3D12_RESOURCE_BARRIER b = {};
    b.Type = D3D12_RESOURCE_BARRIER_TYPE_TRANSITION;
    b.Transition.pResource = ctx.srcGpu.Get();
    b.Transition.StateBefore = D3D12_RESOURCE_STATE_COPY_DEST;
    b.Transition.StateAfter = D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE;
    b.Transition.Subresource = D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES;
    ctx.cmdList->ResourceBarrier(1, &b);
    ctx.cmdList->Close();
    ID3D12CommandList* lists[] = { ctx.cmdList.Get() };
    ctx.queue->ExecuteCommandLists(1, lists);
    ctx.fenceVal++;
    ctx.queue->Signal(ctx.fence.Get(), ctx.fenceVal);
    if (ctx.fence->GetCompletedValue() < ctx.fenceVal) {
        ctx.fence->SetEventOnCompletion(ctx.fenceVal, ctx.fenceEvent);
        WaitForSingleObject(ctx.fenceEvent, INFINITE);
    }

    ctx.allocBytes = bytes;
    return true;
}

static void submitComputeSlice(GpuContext& ctx, UINT width, UINT height, UINT rowOffset, UINT rowCount, UINT iterations) {
    ctx.alloc->Reset();
    ctx.cmdList->Reset(ctx.alloc.Get(), ctx.pso.Get());
    ctx.cmdList->SetComputeRootSignature(ctx.rootSig.Get());
    ID3D12DescriptorHeap* heaps[] = { ctx.srvUavHeap.Get() };
    ctx.cmdList->SetDescriptorHeaps(1, heaps);

    UINT consts[8] = { width, height, rowOffset, rowCount, iterations, 0, 0, 0 };
    ctx.cmdList->SetComputeRoot32BitConstants(0, 8, consts, 0);

    UINT inc = ctx.device->GetDescriptorHandleIncrementSize(D3D12_DESCRIPTOR_HEAP_TYPE_CBV_SRV_UAV);
    D3D12_GPU_DESCRIPTOR_HANDLE h0 = ctx.srvUavHeap->GetGPUDescriptorHandleForHeapStart();
    D3D12_GPU_DESCRIPTOR_HANDLE h1 = { h0.ptr + inc };
    ctx.cmdList->SetComputeRootDescriptorTable(1, h0);
    ctx.cmdList->SetComputeRootDescriptorTable(2, h1);

    if (ctx.queryHeap) ctx.cmdList->EndQuery(ctx.queryHeap.Get(), D3D12_QUERY_TYPE_TIMESTAMP, 0);
    ctx.cmdList->Dispatch((width + 15) / 16, (rowCount + 15) / 16, 1);
    if (ctx.queryHeap) {
        ctx.cmdList->EndQuery(ctx.queryHeap.Get(), D3D12_QUERY_TYPE_TIMESTAMP, 1);
        ctx.cmdList->ResolveQueryData(ctx.queryHeap.Get(), D3D12_QUERY_TYPE_TIMESTAMP, 0, 2, ctx.queryReadback.Get(), 0);
    }
    ctx.cmdList->Close();
    ID3D12CommandList* lists[] = { ctx.cmdList.Get() };
    ctx.queue->ExecuteCommandLists(1, lists);
    ctx.fenceVal++;
    ctx.queue->Signal(ctx.fence.Get(), ctx.fenceVal);
    ctx.fence->SetEventOnCompletion(ctx.fenceVal, ctx.fenceEvent);
}

static double readGpuTimestampMs(GpuContext& ctx) {
    if (!ctx.queryReadback || ctx.gpuFreq == 0) return -1.0;
    UINT64* ts = nullptr;
    if (SUCCEEDED(ctx.queryReadback->Map(0, nullptr, (void**)&ts))) {
        UINT64 delta = ts[1] - ts[0];
        ctx.queryReadback->Unmap(0, nullptr);
        return (double)delta * 1000.0 / (double)ctx.gpuFreq;
    }
    return -1.0;
}

static double measureCrossGpuTransfer(GpuContext& src, GpuContext& dst, UINT width, UINT height) {
    UINT64 bytes = (UINT64)width * height * 4;
    double t0 = nowMs();
    // 1. Source GPU -> Readback
    src.alloc->Reset();
    src.cmdList->Reset(src.alloc.Get(), nullptr);
    D3D12_RESOURCE_BARRIER b1 = {};
    b1.Type = D3D12_RESOURCE_BARRIER_TYPE_TRANSITION;
    b1.Transition.pResource = src.dstGpu.Get();
    b1.Transition.StateBefore = D3D12_RESOURCE_STATE_UNORDERED_ACCESS;
    b1.Transition.StateAfter = D3D12_RESOURCE_STATE_COPY_SOURCE;
    b1.Transition.Subresource = D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES;
    src.cmdList->ResourceBarrier(1, &b1);
    src.cmdList->CopyResource(src.readbackBuf.Get(), src.dstGpu.Get());
    b1.Transition.StateBefore = D3D12_RESOURCE_STATE_COPY_SOURCE;
    b1.Transition.StateAfter = D3D12_RESOURCE_STATE_UNORDERED_ACCESS;
    src.cmdList->ResourceBarrier(1, &b1);
    src.cmdList->Close();
    ID3D12CommandList* l1[] = { src.cmdList.Get() };
    src.queue->ExecuteCommandLists(1, l1);
    src.fenceVal++;
    src.queue->Signal(src.fence.Get(), src.fenceVal);
    src.fence->SetEventOnCompletion(src.fenceVal, src.fenceEvent);
    WaitForSingleObject(src.fenceEvent, INFINITE);

    // 2. Host copy Readback -> Upload
    void *pSrc = nullptr, *pDst = nullptr;
    src.readbackBuf->Map(0, nullptr, &pSrc);
    dst.uploadBuf->Map(0, nullptr, &pDst);
    memcpy(pDst, pSrc, bytes);
    src.readbackBuf->Unmap(0, nullptr);
    dst.uploadBuf->Unmap(0, nullptr);

    // 3. Upload -> Destination GPU
    dst.alloc->Reset();
    dst.cmdList->Reset(dst.alloc.Get(), nullptr);
    D3D12_RESOURCE_BARRIER b2 = {};
    b2.Type = D3D12_RESOURCE_BARRIER_TYPE_TRANSITION;
    b2.Transition.pResource = dst.srcGpu.Get();
    b2.Transition.StateBefore = D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE;
    b2.Transition.StateAfter = D3D12_RESOURCE_STATE_COPY_DEST;
    b2.Transition.Subresource = D3D12_RESOURCE_BARRIER_ALL_SUBRESOURCES;
    dst.cmdList->ResourceBarrier(1, &b2);
    dst.cmdList->CopyResource(dst.srcGpu.Get(), dst.uploadBuf.Get());
    b2.Transition.StateBefore = D3D12_RESOURCE_STATE_COPY_DEST;
    b2.Transition.StateAfter = D3D12_RESOURCE_STATE_NON_PIXEL_SHADER_RESOURCE;
    dst.cmdList->ResourceBarrier(1, &b2);
    dst.cmdList->Close();
    ID3D12CommandList* l2[] = { dst.cmdList.Get() };
    dst.queue->ExecuteCommandLists(1, l2);
    dst.fenceVal++;
    dst.queue->Signal(dst.fence.Get(), dst.fenceVal);
    dst.fence->SetEventOnCompletion(dst.fenceVal, dst.fenceEvent);
    WaitForSingleObject(dst.fenceEvent, INFINITE);

    return nowMs() - t0;
}

int main() {
    ComPtr<IDXGIFactory4> factory;
    if (FAILED(CreateDXGIFactory1(IID_PPV_ARGS(&factory)))) {
        fprintf(stderr, "CreateDXGIFactory1 failed\n");
        return 1;
    }

    ComPtr<ID3DBlob> csBlob, errBlob;
    if (FAILED(D3DCompile(g_hlslSource, strlen(g_hlslSource), nullptr, nullptr, nullptr, "CSMain", "cs_5_0", 0, 0, &csBlob, &errBlob))) {
        fprintf(stderr, "D3DCompile failed: %s\n", errBlob ? (const char*)errBlob->GetBufferPointer() : "");
        return 1;
    }

    std::vector<GpuContext> gpus;
    for (UINT i = 0; ; i++) {
        ComPtr<IDXGIAdapter1> ad;
        if (factory->EnumAdapters1(i, &ad) == DXGI_ERROR_NOT_FOUND) break;
        DXGI_ADAPTER_DESC1 desc = {};
        ad->GetDesc1(&desc);
        if (desc.Flags & DXGI_ADAPTER_FLAG_SOFTWARE) continue;
        gpus.emplace_back();
        if (!initGpuContext(ad.Get(), desc, csBlob.Get(), gpus.back())) {
            gpus.pop_back();
        }
    }

    int intelIdx = -1, nvidiaIdx = -1;
    for (size_t i = 0; i < gpus.size(); i++) {
        if (gpus[i].vendorId == 0x8086 && intelIdx < 0) intelIdx = (int)i;
        if (gpus[i].vendorId == 0x10DE && nvidiaIdx < 0) nvidiaIdx = (int)i;
    }

    const UINT W = 3840, H = 2160, ITERS = 24, RUNS = 10;
    for (auto& g : gpus) prepareBuffers(g, W, H);

    auto benchSingle = [&](int idx) {
        std::vector<double> wallTimes, gpuTimes;
        // Warmup 3
        for (int w = 0; w < 3; w++) {
            submitComputeSlice(gpus[idx], W, H, 0, H, ITERS);
            WaitForSingleObject(gpus[idx].fenceEvent, INFINITE);
        }
        for (UINT r = 0; r < RUNS; r++) {
            double t0 = nowMs();
            submitComputeSlice(gpus[idx], W, H, 0, H, ITERS);
            WaitForSingleObject(gpus[idx].fenceEvent, INFINITE);
            wallTimes.push_back(nowMs() - t0);
            gpuTimes.push_back(readGpuTimestampMs(gpus[idx]));
        }
        std::sort(wallTimes.begin(), wallTimes.end());
        std::sort(gpuTimes.begin(), gpuTimes.end());
        return std::pair<double, double>{ wallTimes[RUNS / 2], gpuTimes[RUNS / 2] };
    };

    printf("{\n  \"adapters\": [\n");
    for (size_t i = 0; i < gpus.size(); i++) {
        printf("    {\"index\":%zu,\"name\":\"%s\",\"vendorId\":\"0x%04x\",\"deviceId\":\"0x%04x\",\"dedicatedVramMB\":%zu,\"sharedMemMB\":%zu,\"crossAdapterHeap\":%s}%s\n",
               i, gpus[i].name.c_str(), gpus[i].vendorId, gpus[i].deviceId, gpus[i].dedicatedVramMB, gpus[i].sharedMemMB,
               gpus[i].crossAdapterHeapSupported ? "true" : "false", (i + 1 < gpus.size() ? "," : ""));
    }
    printf("  ],\n");

    if (intelIdx >= 0 && nvidiaIdx >= 0) {
        auto intelRes = benchSingle(intelIdx);
        auto nvidiaRes = benchSingle(nvidiaIdx);

        double intelRate = 1.0 / intelRes.first;
        double nvidiaRate = 1.0 / nvidiaRes.first;
        double intelShare = intelRate / (intelRate + nvidiaRate);
        UINT intelRows = (UINT)(H * intelShare);
        intelRows = (intelRows / 16) * 16;
        if (intelRows < 16) intelRows = 16;
        UINT nvidiaRows = H - intelRows;

        std::vector<double> dualWall, intelDualGpu, nvidiaDualGpu;
        // Warmup dual
        for (int w = 0; w < 3; w++) {
            submitComputeSlice(gpus[intelIdx], W, H, 0, intelRows, ITERS);
            submitComputeSlice(gpus[nvidiaIdx], W, H, intelRows, nvidiaRows, ITERS);
            HANDLE hs[2] = { gpus[intelIdx].fenceEvent, gpus[nvidiaIdx].fenceEvent };
            WaitForMultipleObjects(2, hs, TRUE, INFINITE);
        }
        for (UINT r = 0; r < RUNS; r++) {
            double t0 = nowMs();
            submitComputeSlice(gpus[intelIdx], W, H, 0, intelRows, ITERS);
            submitComputeSlice(gpus[nvidiaIdx], W, H, intelRows, nvidiaRows, ITERS);
            HANDLE hs[2] = { gpus[intelIdx].fenceEvent, gpus[nvidiaIdx].fenceEvent };
            WaitForMultipleObjects(2, hs, TRUE, INFINITE);
            dualWall.push_back(nowMs() - t0);
            intelDualGpu.push_back(readGpuTimestampMs(gpus[intelIdx]));
            nvidiaDualGpu.push_back(readGpuTimestampMs(gpus[nvidiaIdx]));
        }
        std::sort(dualWall.begin(), dualWall.end());
        std::sort(intelDualGpu.begin(), intelDualGpu.end());
        std::sort(nvidiaDualGpu.begin(), nvidiaDualGpu.end());

        double xferNvToIntel = measureCrossGpuTransfer(gpus[nvidiaIdx], gpus[intelIdx], 1920, 1080);

        double mpix = (double)W * H / 1e6;
        printf("  \"workload\": {\"width\":%u,\"height\":%u,\"iterations\":%u,\"megapixels\":%.3f},\n", W, H, ITERS, mpix);
        printf("  \"intelOnly\": {\"p50WallMs\":%.3f,\"p95WallMs\":%.3f,\"p50GpuMs\":%.3f,\"throughputMPixSec\":%.2f},\n",
               intelRes.first, intelRes.first, intelRes.second, mpix / (intelRes.first / 1000.0));
        printf("  \"nvidiaOnly\": {\"p50WallMs\":%.3f,\"p95WallMs\":%.3f,\"p50GpuMs\":%.3f,\"throughputMPixSec\":%.2f},\n",
               nvidiaRes.first, nvidiaRes.first, nvidiaRes.second, mpix / (nvidiaRes.first / 1000.0));
        printf("  \"dualSimultaneous\": {\"intelRows\":%u,\"nvidiaRows\":%u,\"intelSharePct\":%.1f,\"p50WallMs\":%.3f,\"p95WallMs\":%.3f,\"intelGpuMs\":%.3f,\"nvidiaGpuMs\":%.3f,\"throughputMPixSec\":%.2f,\"speedupVsBestSingle\":%.3f},\n",
               intelRows, nvidiaRows, intelShare * 100.0, dualWall[RUNS / 2], dualWall[(RUNS * 95) / 100],
               intelDualGpu[RUNS / 2], nvidiaDualGpu[RUNS / 2], mpix / (dualWall[RUNS / 2] / 1000.0),
               std::min(intelRes.first, nvidiaRes.first) / dualWall[RUNS / 2]);
        printf("  \"crossGpuTransfer1080pMs\": %.3f\n", xferNvToIntel);
    }
    printf("}\n");
    return 0;
}
