# GPT-5.4 And Image2 Call Code Reference

这个文件只记录调用代码位置和最小可复用写法。API key 不写进文档，使用环境变量传入。

## GPT-5.4 Chat API

主要代码位置：

- `scripts/stage1_explore_agent.py`
- `scripts/explore_skill_agent.py`
- `scripts/state_transition_agent.py`
- `scripts/semantic_judgment_agent.py`
- `scripts/segment_transition_judge.py`

默认配置：

```python
DEFAULT_BASE_URL = "https://xiaoai.plus/v1"
DEFAULT_MODEL = "gpt-5.4"
```

最小调用函数，来自 `scripts/stage1_explore_agent.py`：

```python
def call_chat_completions(args, messages):
    api_key = args.api_key or os.environ.get(args.api_key_env) or os.environ.get("OPENAI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "Missing API key. Set {} or OPENAI_API_KEY, or pass --api-key.".format(args.api_key_env)
        )
    url = args.base_url.rstrip("/") + "/chat/completions"
    payload = {
        "model": args.model,
        "messages": messages,
        "temperature": args.temperature,
        "max_tokens": args.max_tokens,
        "stream": False,
    }
    if not args.no_response_format:
        payload["response_format"] = {"type": "json_object"}
    headers = {
        "Content-Type": "application/json",
        "Authorization": "Bearer {}".format(api_key),
    }
    response = requests.post(url, headers=headers, data=json.dumps(payload), timeout=args.timeout)
    if response.status_code >= 400:
        raise RuntimeError("API error {}: {}".format(response.status_code, response.text[:2000]))
    return response.json()
```

示例运行：

```bash
export XIAOAI_API_KEY="YOUR_GPT_API_KEY"

/cpfs01/zsy_workspace/zsy/bin/python scripts/stage1_explore_agent.py \
  --base-url https://xiaoai.plus/v1 \
  --model gpt-5.4 \
  --api-key-env XIAOAI_API_KEY
```

## Image2 API

本地 image2 脚本位置：

```text
/cpfs01/zsy_workspace/hyz_workspace/video_generator/image2_api/image2.py
```

Data-Pyramid 封装代码：

- `scripts/image2_state_transition_runner.py`
- 根目录示例：`transition_use.py`
- 使用说明：`doc/image2_usage.txt`

默认 image2 信息：

```python
DEFAULT_BASE_URL = "https://www.right.codes/draw"
DEFAULT_MODEL = "gpt-image-2"
```

最小 CLI 调用：

```bash
export IMAGE2_API_KEY="YOUR_IMAGE2_KEY"

/cpfs01/zsy_workspace/zsy/bin/python \
  /cpfs01/zsy_workspace/hyz_workspace/video_generator/image2_api/image2.py \
  --image /path/to/start_frame.jpg \
  --image /path/to/end_frame.jpg \
  --n 2 \
  --size 768x768 \
  --timeout 420 \
  --max-retries-524 6 \
  --base-url https://www.right.codes/draw \
  --model gpt-image-2 \
  --prompt "Use the first image as the start frame and the second image as the end frame. Generate two realistic first-person indoor transition frames. Keep spatial continuity and avoid jump cuts."
```

封装 runner 调用：

```bash
export IMAGE2_API_KEY="YOUR_IMAGE2_KEY"

PYTHONPATH=scripts /cpfs01/zsy_workspace/zsy/bin/python \
  scripts/image2_state_transition_runner.py \
  --request /path/to/state_transition_request.json \
  --output-dir /path/to/image2_generated \
  --provider image2-api \
  --api-key-env IMAGE2_API_KEY \
  --image2-python /cpfs01/zsy_workspace/zsy/bin/python \
  --image2-script /cpfs01/zsy_workspace/hyz_workspace/video_generator/image2_api/image2.py \
  --image2-size 768x768 \
  --image2-timeout 420 \
  --image2-max-retries-524 6 \
  --image2-base-url https://www.right.codes/draw \
  --image2-model gpt-image-2
```

封装 runner 内部关键函数，来自 `scripts/image2_state_transition_runner.py`：

```python
def call_image2_cli(args, request, output_dir, evidence, payload, api_key):
    if not api_key:
        raise RuntimeError("Missing image2 API key.")
    script = Path(args.image2_script)
    if not script.exists():
        raise FileNotFoundError("image2 script not found: {}".format(script))
    evidence_refs = select_reference_images(evidence, args.image2_max_reference_images)
    if not evidence_refs:
        raise RuntimeError("image2-api provider needs at least one evidence frame.")

    frame_dir = output_dir / "generated_frames_image2"
    frame_dir.mkdir(parents=True, exist_ok=True)
    python_bin = pick_image2_python(args.image2_python)

    frames = []
    for i, prompt_item in enumerate(payload.get("prompts") or [], 1):
        dst = frame_dir / "{:04d}.png".format(i)
        refs = references_for_frame(args, evidence_refs, frames)
        prompt = prompt_with_conditioning_hint(
            prompt_item.get("prompt", ""),
            previous_frame_available=bool(frames),
        )
        cmd = [python_bin, str(script)]
        for ref in refs:
            cmd.extend(["--image", str(ref)])
        cmd.extend([
            "--n", "1",
            "--size", args.image2_size,
            "--timeout", str(args.image2_timeout),
            "--max-retries-524", str(args.image2_max_retries_524),
            "--prompt", prompt,
            "--output", str(dst),
            "--output-dir", str(frame_dir),
        ])
        if args.image2_base_url:
            cmd.extend(["--base-url", args.image2_base_url])
        if args.image2_model:
            cmd.extend(["--model", args.image2_model])

        child_env = os.environ.copy()
        child_env.setdefault("RIGHT_CODES_API_KEY", api_key)
        child_env.setdefault("OPENAI_API_KEY", api_key)
        result = run(cmd, capture=True, env=child_env)
        if result.returncode != 0:
            raise RuntimeError("image2 frame {} failed".format(i))
        frames.append(str(dst))

    return frames
```
